export type ApiErrorKind =
  | 'network'
  | 'unauthorized'
  | 'forbidden'
  | 'notFound'
  | 'rateLimited'
  | 'server'
  | 'unexpected'

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status?: number
  readonly retryAfterSeconds?: number
  readonly field?: string

  constructor(kind: ApiErrorKind, status?: number, retryAfterSeconds?: number, field?: string) {
    super(`API request failed: ${kind}`)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
    this.retryAfterSeconds = retryAfterSeconds
    this.field = field
  }
}

export function asApiError(error: unknown): ApiError {
  return error instanceof ApiError ? error : new ApiError('unexpected')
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
  const response = await authorizedSend(path, options)
  if (response.status === 204) {
    return undefined as T
  }
  try {
    return (await response.json()) as T
  } catch (error) {
    if (isAbortError(error)) {
      throw error
    }
    throw new ApiError('unexpected', response.status)
  }
}

export async function apiDownload(
  path: string,
  { signal, onProgress }: DownloadOptions = {},
): Promise<Download> {
  const response = await authorizedSend(path, { signal })
  const type = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()
  if (type !== ARCHIVE_TYPE || !response.body) {
    await response.body?.cancel().catch(() => undefined)
    throw new ApiError('unexpected', response.status)
  }
  const reader = response.body.getReader()
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let receivedBytes = 0
  try {
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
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

function readFilename(headers: Headers) {
  const name = headers.get('Content-Disposition')?.match(/filename="([^"]*)"/)?.[1]
  return name && /^\w[\w.-]*\.zip$/.test(name) ? name : ARCHIVE_FALLBACK_NAME
}

async function authorizedSend(path: string, options: RequestOptions) {
  let response = await send(path, options)
  if (response.status === 401 && refreshHolds === 0) {
    response = await replayAfterRefresh(path, options)
  }
  if (!response.ok) {
    throw await toApiError(response)
  }
  return response
}

async function send(path: string, { method = 'GET', body, signal }: RequestOptions) {
  try {
    return await fetch(path, {
      method,
      signal,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch (error) {
    if (isAbortError(error)) {
      throw error
    }
    throw new ApiError('network')
  }
}

async function replayAfterRefresh(path: string, options: RequestOptions) {
  try {
    await refreshSession()
  } catch (error) {
    if (error instanceof ApiError && error.kind === 'unauthorized') {
      sessionLostListener?.()
    }
    throw error
  }
  const response = await send(path, options)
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
    return new ApiError('notFound', status)
  }
  if (status === 429) {
    const seconds = Number(
      headers.get('Retry-After') ??
        headers.get('Retry-After-signIn') ??
        headers.get('Retry-After-usernameCheck') ??
        headers.get('Retry-After-accountDeletion'),
    )
    return new ApiError('rateLimited', status, seconds > 0 ? Math.ceil(seconds) : undefined)
  }
  const field = status === 400 || status === 409 ? await readErrorField(response) : undefined
  return new ApiError(status >= 500 ? 'server' : 'unexpected', status, undefined, field)
}

async function readErrorField(response: Response) {
  try {
    const body = (await response.json()) as { field?: unknown } | null
    return typeof body?.field === 'string' ? body.field : undefined
  } catch (error) {
    if (isAbortError(error)) {
      throw error
    }
    return undefined
  }
}

function isAbortError(error: unknown) {
  return typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError'
}
