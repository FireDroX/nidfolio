export type ApiErrorKind =
  | 'network'
  | 'unauthorized'
  | 'forbidden'
  | 'notFound'
  | 'rateLimited'
  | 'tooLarge'
  | 'server'
  | 'unexpected'

export interface ApiErrorDetails {
  retryAfterSeconds?: number
  field?: string
  missing?: string[]
  code?: string
  file?: string
  reason?: string
  results?: unknown
}

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status?: number
  readonly retryAfterSeconds?: number
  readonly field?: string
  readonly missing?: string[]
  readonly code?: string
  readonly file?: string
  readonly reason?: string
  readonly results?: unknown

  constructor(kind: ApiErrorKind, status?: number, details: ApiErrorDetails = {}) {
    super(`API request failed: ${kind}`)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
    this.retryAfterSeconds = details.retryAfterSeconds
    this.field = details.field
    this.missing = details.missing
    this.code = details.code
    this.file = details.file
    this.reason = details.reason
    this.results = details.results
  }
}

export function asApiError(error: unknown): ApiError {
  return error instanceof ApiError ? error : new ApiError('unexpected')
}

export class UnreadableFileError extends ApiError {
  constructor() {
    super('unexpected')
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
}

export interface DownloadOptions {
  signal?: AbortSignal
  onProgress?: (receivedBytes: number) => void
}

export interface Download {
  blob: Blob
  filename: string
}

export interface UploadOptions {
  method: 'POST' | 'PUT'
  form: FormData
  signal?: AbortSignal
  onProgress?: (sentBytes: number, totalBytes: number) => void
  onSent?: () => void
}

export const DOWNLOAD_STALL_MS = 70_000
export const UPLOAD_STALL_MS = 70_000

const ARCHIVE_TYPE = 'application/zip'
const ARCHIVE_FALLBACK_NAME = 'export.zip'

let sessionLostListener: (() => void) | undefined
let pendingRefresh: Promise<void> | undefined
let refreshHolds = 0

export function onSessionLost(listener: () => void): () => void {
  sessionLostListener = listener
  return () => {
    if (sessionLostListener === listener) {
      sessionLostListener = undefined
    }
  }
}

export async function withoutRefresh<T>(task: () => Promise<T>): Promise<T> {
  refreshHolds += 1
  try {
    await pendingRefresh?.catch(() => undefined)
    return await task()
  } finally {
    refreshHolds -= 1
  }
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await authorizedSend(() => send(path, options))
  if (response.status === 204) {
    return undefined as T
  }
  return readJson<T>(response)
}

export async function apiUpload<T>(path: string, options: UploadOptions): Promise<T> {
  return readJson<T>(await authorizedSend(() => sendUpload(path, options)))
}

async function readJson<T>(response: Response): Promise<T> {
  try {
    return (await response.json()) as T
  } catch (error) {
    if (isAbortError(error)) {
      throw error
    }
    throw new ApiError('unexpected', response.status)
  }
}

export async function apiBlob(path: string, options: RequestOptions = {}): Promise<Blob> {
  const response = await authorizedSend(() => send(path, options))
  try {
    return await response.blob()
  } catch (error) {
    if (isAbortError(error)) {
      throw error
    }
    throw new ApiError('network')
  }
}

export async function apiDownload(
  path: string,
  { signal, onProgress }: DownloadOptions = {},
): Promise<Download> {
  const connection = new AbortController()
  const close = () => connection.abort()
  signal?.addEventListener('abort', close)
  if (signal?.aborted) {
    close()
  }
  try {
    const response = await withStallLimit(
      authorizedSend(() => send(path, { signal: connection.signal })),
      close,
    )
    return await readArchive(response, close, onProgress)
  } finally {
    signal?.removeEventListener('abort', close)
  }
}

async function readArchive(
  response: Response,
  close: () => void,
  onProgress?: (receivedBytes: number) => void,
): Promise<Download> {
  const type = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()
  if (type !== ARCHIVE_TYPE || !response.body) {
    await response.body?.cancel().catch(() => undefined)
    throw new ApiError('unexpected', response.status)
  }
  const reader = response.body.getReader()
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let receivedBytes = 0
  try {
    const read = () => withStallLimit(reader.read(), close)
    for (let part = await read(); !part.done; part = await read()) {
      chunks.push(part.value)
      receivedBytes += part.value.byteLength
      onProgress?.(receivedBytes)
    }
  } catch (error) {
    if (isAbortError(error)) {
      throw error
    }
    throw new ApiError('network')
  }
  return {
    blob: new Blob(chunks, { type: ARCHIVE_TYPE }),
    filename: readFilename(response.headers),
  }
}

async function withStallLimit<T>(step: Promise<T>, close: () => void): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const stalled = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new ApiError('network'))
      close()
    }, DOWNLOAD_STALL_MS)
  })
  try {
    return await Promise.race([step, stalled])
  } finally {
    clearTimeout(timer)
  }
}

function readFilename(headers: Headers) {
  const name = headers.get('Content-Disposition')?.match(/filename="([^"]*)"/)?.[1]
  return name && /^\w[\w.-]*\.zip$/.test(name) ? name : ARCHIVE_FALLBACK_NAME
}

async function authorizedSend(transport: () => Promise<Response>) {
  let response = await transport()
  if (response.status === 401 && refreshHolds === 0) {
    response = await replayAfterRefresh(transport)
  }
  if (!response.ok) {
    throw await toApiError(response)
  }
  return response
}

async function send(path: string, { method = 'GET', body, signal }: RequestOptions) {
  const json = body !== undefined && !(body instanceof FormData)
  try {
    return await fetch(path, {
      method,
      signal,
      headers: json ? { 'Content-Type': 'application/json' } : undefined,
      body: json ? JSON.stringify(body) : (body as FormData | undefined),
    })
  } catch (error) {
    if (isAbortError(error)) {
      throw error
    }
    throw new ApiError('network')
  }
}

async function sendUpload(path: string, options: UploadOptions) {
  await assertReadable(options.form)
  let sent = false
  const onSent = () => {
    sent = true
    options.onSent?.()
  }
  try {
    return await transmit(path, { ...options, onSent })
  } catch (error) {
    if (!sent && asApiError(error).kind === 'network') {
      await assertReadable(options.form)
    }
    throw error
  }
}

async function assertReadable(form: FormData) {
  for (const value of form.values()) {
    if (typeof value !== 'string') {
      try {
        await value.slice(0, 1).arrayBuffer()
      } catch {
        throw new UnreadableFileError()
      }
    }
  }
}

function transmit(path: string, { method, form, signal, onProgress, onSent }: UploadOptions) {
  return new Promise<Response>((resolve, reject) => {
    const cancelled = () => new DOMException('The upload was cancelled', 'AbortError')
    if (signal?.aborted) {
      reject(cancelled())
      return
    }
    const request = new XMLHttpRequest()
    let stall: ReturnType<typeof setTimeout> | undefined
    const settle = () => {
      clearTimeout(stall)
      signal?.removeEventListener('abort', cancel)
    }
    const fail = (error: Error) => {
      settle()
      reject(error)
    }
    const giveUp = (error: Error) => {
      fail(error)
      request.abort()
    }
    const cancel = () => giveUp(cancelled())
    const watch = () => {
      clearTimeout(stall)
      stall = setTimeout(() => giveUp(new ApiError('network')), UPLOAD_STALL_MS)
    }
    request.upload.onprogress = ({ loaded, total }) => {
      watch()
      onProgress?.(loaded, total)
    }
    request.upload.onload = () => {
      clearTimeout(stall)
      onSent?.()
    }
    request.onload = () => {
      settle()
      resolve(toResponse(request))
    }
    request.onerror = () => fail(new ApiError('network'))
    signal?.addEventListener('abort', cancel)
    request.open(method, path)
    watch()
    request.send(form)
  })
}

function toResponse(request: XMLHttpRequest) {
  const headers = new Headers()
  for (const line of request.getAllResponseHeaders().split('\r\n')) {
    const colon = line.indexOf(':')
    if (colon > 0) {
      headers.append(line.slice(0, colon), line.slice(colon + 1).trim())
    }
  }
  return new Response(request.responseText || null, { status: request.status, headers })
}

async function replayAfterRefresh(transport: () => Promise<Response>) {
  try {
    await refreshSession()
  } catch (error) {
    if (error instanceof ApiError && error.kind === 'unauthorized') {
      sessionLostListener?.()
    }
    throw error
  }
  const response = await transport()
  if (response.status === 401) {
    sessionLostListener?.()
  }
  return response
}

function refreshSession(): Promise<void> {
  pendingRefresh ??= requestRefresh().finally(() => {
    pendingRefresh = undefined
  })
  return pendingRefresh
}

async function requestRefresh() {
  const response = await send('/api/auth/refresh', { method: 'POST' })
  if (!response.ok) {
    throw await toApiError(response)
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  const { status, headers } = response
  if (status === 401) {
    return new ApiError('unauthorized', status)
  }
  if (status === 403) {
    return new ApiError('forbidden', status)
  }
  if (status === 404) {
    return new ApiError('notFound', status, await readErrorBody(response))
  }
  if (status === 429) {
    const seconds = Number(
      headers.get('Retry-After') ??
        headers.get('Retry-After-signIn') ??
        headers.get('Retry-After-usernameCheck') ??
        headers.get('Retry-After-accountDeletion') ??
        headers.get('Retry-After-avatarUpload') ??
        headers.get('Retry-After-projectUpload') ??
        headers.get('Retry-After-projectImageUpload') ??
        headers.get('Retry-After-githubImport') ??
        headers.get('Retry-After-githubFolders') ??
        headers.get('Retry-After-report'),
    )
    const retryAfterSeconds = seconds > 0 ? Math.ceil(seconds) : undefined
    return new ApiError('rateLimited', status, { retryAfterSeconds })
  }
  const details = [400, 409, 413, 503].includes(status) ? await readErrorBody(response) : {}
  const kind = status === 413 ? 'tooLarge' : status >= 500 ? 'server' : 'unexpected'
  return new ApiError(kind, status, details)
}

async function readErrorBody(response: Response): Promise<ApiErrorDetails> {
  const text = (value: unknown) => (typeof value === 'string' ? value : undefined)
  try {
    const body = (await response.json()) as Partial<
      Record<keyof ApiErrorDetails | 'error', unknown>
    > | null
    const missing = response.status === 409 ? body?.missing : undefined
    return {
      field: text(body?.field),
      code: text(body?.code),
      file: text(body?.file),
      reason: text(body?.error),
      results: body?.results,
      missing:
        Array.isArray(missing) && missing.every((item) => typeof item === 'string')
          ? missing
          : undefined,
    }
  } catch (error) {
    if (isAbortError(error)) {
      throw error
    }
    return {}
  }
}

export function isAbortError(error: unknown) {
  return typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError'
}
