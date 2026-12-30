import { afterEach, describe, expect, it, vi } from 'vitest'
import { archive, offline, status, stubApi, zip, type Reply } from '../test/api'
import { stubXhr } from '../test/xhr'
import {
  ApiError,
  apiDownload,
  apiRequest,
  apiUpload,
  DOWNLOAD_STALL_MS,
  onSessionLost,
  UPLOAD_STALL_MS,
  UnreadableFileError,
} from './client'

const ok: Reply = () => Response.json({ value: 1 })
const REFRESH = 'POST /api/auth/refresh'
const THING = 'GET /api/thing'

function once(first: Reply, then: Reply): Reply {
  let used = false
  return () => {
    if (used) {
      return then()
    }
    used = true
    return first()
  }
}

function listen() {
  const listener = vi.fn()
  unsubscribe = onSessionLost(listener)
  return listener
}

let unsubscribe: (() => void) | undefined

describe('apiRequest', () => {
  afterEach(() => {
    unsubscribe?.()
    vi.unstubAllGlobals()
  })

  it('returns the JSON body', async () => {
    stubApi({ [THING]: ok })

    await expect(apiRequest('/api/thing')).resolves.toEqual({ value: 1 })
  })

  it('sends a JSON body to a relative address', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      apiRequest('/api/thing', { method: 'POST', body: { name: 'a' } }),
    ).resolves.toBeUndefined()
    expect(fetchMock).toHaveBeenCalledWith('/api/thing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"name":"a"}',
      signal: undefined,
    })
  })

  it('sends a form as it is, leaving its content type to the browser', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)
    const body = new FormData()

    await apiRequest('/api/thing', { method: 'PUT', body })

    expect(fetchMock).toHaveBeenCalledWith('/api/thing', {
      method: 'PUT',
      headers: undefined,
      body,
      signal: undefined,
    })
  })

  it.each([
    [400, 'unexpected'],
    [403, 'forbidden'],
    [404, 'notFound'],
    [413, 'tooLarge'],
    [429, 'rateLimited'],
    [500, 'server'],
    [503, 'server'],
  ])('turns a %i into a %s error', async (code, kind) => {
    stubApi({ [THING]: status(code) })

    await expect(apiRequest('/api/thing')).rejects.toMatchObject({ kind, status: code })
  })

  it.each<[Record<string, string>, number | undefined]>([
    [{ 'Retry-After': '30' }, 30],
    [{ 'Retry-After': '3412' }, 3412],
    [{ 'Retry-After-signIn': '12' }, undefined],
    [{ 'Retry-After': 'later' }, undefined],
    [{}, undefined],
  ])('reads the delay of a 429 from %o', async (headers, retryAfterSeconds) => {
    stubApi({ [THING]: status(429, headers) })

    await expect(apiRequest('/api/thing')).rejects.toMatchObject({ retryAfterSeconds })
  })

  it('reads the code of a 429 beside its delay', async () => {
    const body = { error: 'no', code: 'cv_import_hourly_limit' }
    stubApi({
      [THING]: () => Response.json(body, { status: 429, headers: { 'Retry-After': '30' } }),
    })

    await expect(apiRequest('/api/thing')).rejects.toMatchObject({
      kind: 'rateLimited',
      code: 'cv_import_hourly_limit',
      retryAfterSeconds: 30,
    })
  })

  it.each<[string, string | null]>([
    ['an empty body', null],
    ['a body that is not JSON', 'Too many requests'],
  ])('keeps the delay of a 429 with %s', async (_, body) => {
    stubApi({
      [THING]: () => new Response(body, { status: 429, headers: { 'Retry-After': '30' } }),
    })

    await expect(apiRequest('/api/thing')).rejects.toMatchObject({
      kind: 'rateLimited',
      code: undefined,
      retryAfterSeconds: 30,
    })
  })

  it.each([400, 409])('reads the field of a %i', async (code) => {
    stubApi({ [THING]: () => Response.json({ error: 'no', field: 'username' }, { status: code }) })

    await expect(apiRequest('/api/thing')).rejects.toMatchObject({
      status: code,
      field: 'username',
    })
  })

  it.each<[string, Reply]>([
    ['no body', status(409)],
    ['a body that is not JSON', () => new Response('<html>', { status: 409 })],
    ['a null body', () => Response.json(null, { status: 409 })],
    ['no field', () => Response.json({ error: 'no' }, { status: 409 })],
    ['a field that is not text', () => Response.json({ field: 4 }, { status: 400 })],
    ['another status', () => Response.json({ field: 'username' }, { status: 500 })],
  ])('has no field with %s', async (_, reply) => {
    stubApi({ [THING]: reply })

    const error = await apiRequest('/api/thing').catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).field).toBeUndefined()
  })

  it.each([404, 409, 503])('reads the reason and the results of a %i', async (code) => {
    const results = [{ id: 1, status: code, error: 'no' }]
    stubApi({ [THING]: () => Response.json({ error: 'no', results }, { status: code }) })

    await expect(apiRequest('/api/thing')).rejects.toMatchObject({
      status: code,
      reason: 'no',
      results,
    })
  })

  it('reads what a 409 reports as missing', async () => {
    const missing = ['displayName', 'headline']
    stubApi({ [THING]: () => Response.json({ error: 'no', missing }, { status: 409 }) })

    await expect(apiRequest('/api/thing')).rejects.toMatchObject({ status: 409, missing })
  })

  it.each<[string, Reply]>([
    ['no list', () => Response.json({ error: 'no' }, { status: 409 })],
    ['a list that is text', () => Response.json({ missing: 'headline' }, { status: 409 })],
    ['a list with a number', () => Response.json({ missing: ['headline', 4] }, { status: 409 })],
    ['another status', () => Response.json({ missing: ['headline'] }, { status: 400 })],
  ])('has nothing missing with %s', async (_, reply) => {
    stubApi({ [THING]: reply })

    const error = await apiRequest('/api/thing').catch((caught: unknown) => caught)

    expect((error as ApiError).missing).toBeUndefined()
  })

  it('rethrows an abort met while reading the error body', async () => {
    const abort = new DOMException('aborted', 'AbortError')
    const response = new Response(null, { status: 409 })
    vi.spyOn(response, 'json').mockRejectedValue(abort)
    stubApi({ [THING]: () => response })

    await expect(apiRequest('/api/thing')).rejects.toBe(abort)
  })

  it('reports a network failure', async () => {
    stubApi({ [THING]: offline })

    await expect(apiRequest('/api/thing')).rejects.toMatchObject({ kind: 'network' })
  })

  it('rethrows an abort untouched', async () => {
    const abort = new DOMException('aborted', 'AbortError')
    stubApi({ [THING]: () => Promise.reject(abort) })

    await expect(apiRequest('/api/thing')).rejects.toBe(abort)
  })

  it('reports a successful answer that is not JSON', async () => {
    stubApi({ [THING]: () => new Response('<html>') })

    await expect(apiRequest('/api/thing')).rejects.toMatchObject({ kind: 'unexpected' })
  })

  it('refreshes the session on a 401, then replays the request', async () => {
    const lost = listen()
    const { calls } = stubApi({ [THING]: once(status(401), ok), [REFRESH]: status(204) })

    await expect(apiRequest('/api/thing')).resolves.toEqual({ value: 1 })
    expect(calls).toEqual([THING, REFRESH, THING])
    expect(lost).not.toHaveBeenCalled()
  })

  it('shares one refresh between concurrent requests', async () => {
    const { calls } = stubApi({
      [THING]: once(status(401), ok),
      'GET /api/other': once(status(401), ok),
      [REFRESH]: status(204),
    })

    await Promise.all([apiRequest('/api/thing'), apiRequest('/api/other')])
    expect(calls.filter((call) => call === REFRESH)).toHaveLength(1)
    expect(calls).toHaveLength(5)
  })

  it('refreshes again the next time the access expires', async () => {
    const { calls, replies } = stubApi({ [THING]: once(status(401), ok), [REFRESH]: status(204) })
    await apiRequest('/api/thing')
    replies[THING] = once(status(401), ok)
    await apiRequest('/api/thing')

    expect(calls.filter((call) => call === REFRESH)).toHaveLength(2)
  })

  it('declares the session lost when the refresh answers 401', async () => {
    const lost = listen()
    const { calls } = stubApi({ [THING]: status(401), [REFRESH]: status(401) })

    await expect(apiRequest('/api/thing')).rejects.toMatchObject({ kind: 'unauthorized' })
    expect(calls).toEqual([THING, REFRESH])
    expect(lost).toHaveBeenCalledTimes(1)
  })

  it('replays only once', async () => {
    const lost = listen()
    const { calls } = stubApi({ [THING]: status(401), [REFRESH]: status(204) })

    await expect(apiRequest('/api/thing')).rejects.toMatchObject({ kind: 'unauthorized' })
    expect(calls).toEqual([THING, REFRESH, THING])
    expect(lost).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['a server error', status(500), 'server'],
    ['a rate limit', status(429), 'rateLimited'],
    ['a network failure', offline, 'network'],
  ])('keeps the session when the refresh meets %s', async (_, refresh, kind) => {
    const lost = listen()
    const { calls } = stubApi({ [THING]: status(401), [REFRESH]: refresh })

    await expect(apiRequest('/api/thing')).rejects.toMatchObject({ kind })
    expect(calls).toEqual([THING, REFRESH])
    expect(lost).not.toHaveBeenCalled()
  })

  it('stops telling an unregistered listener', async () => {
    const lost = listen()
    unsubscribe?.()
    stubApi({ [THING]: status(401), [REFRESH]: status(401) })

    await expect(apiRequest('/api/thing')).rejects.toMatchObject({ kind: 'unauthorized' })
    expect(lost).not.toHaveBeenCalled()
  })
})

describe('apiDownload', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('returns the archive with its name, telling how much has arrived', async () => {
    const file = archive()
    stubApi({ [THING]: file.reply })
    const received: number[] = []

    const download = apiDownload('/api/thing', { onProgress: (bytes) => received.push(bytes) })
    file.send(2)
    file.send(3)
    file.end()

    await expect(download).resolves.toMatchObject({ filename: 'export-2026-12-22.zip' })
    expect((await download).blob.size).toBe(5)
    expect(received).toEqual([2, 5])
  })

  it.each(['', '../secret.zip', '.hidden.zip', 'page.html'])(
    'replaces the unsafe name %j',
    async (name) => {
      const file = archive(name)
      file.end()
      stubApi({ [THING]: file.reply })

      await expect(apiDownload('/api/thing')).resolves.toMatchObject({ filename: 'export.zip' })
    },
  )

  it('falls back to a default name without a Content-Disposition', async () => {
    stubApi({
      [THING]: () => new Response('zip', { headers: { 'Content-Type': 'application/zip' } }),
    })

    await expect(apiDownload('/api/thing')).resolves.toMatchObject({ filename: 'export.zip' })
  })

  it('refuses an answer that is not an archive', async () => {
    stubApi({ [THING]: ok })

    await expect(apiDownload('/api/thing')).rejects.toMatchObject({
      kind: 'unexpected',
      status: 200,
    })
  })

  it('turns a body cut mid-way into a network error', async () => {
    const file = archive()
    stubApi({ [THING]: file.reply })

    const download = apiDownload('/api/thing', { onProgress: () => file.cut() })
    file.send(2)

    await expect(download).rejects.toMatchObject({ kind: 'network' })
  })

  it.each<[string, () => Reply]>([
    ['before the answer', () => () => new Promise<Response>(() => {})],
    [
      'mid-way',
      () => {
        const file = archive()
        file.send(2)
        return file.reply
      },
    ],
  ])('gives up and closes the connection when it goes silent %s', async (_, silent) => {
    vi.useFakeTimers()
    stubApi({ [THING]: silent() })
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    const failed = vi.fn()

    const download = apiDownload('/api/thing').catch(failed)
    await vi.advanceTimersByTimeAsync(DOWNLOAD_STALL_MS - 1)
    expect(failed).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    await download

    expect(failed).toHaveBeenCalledWith(expect.objectContaining({ kind: 'network' }))
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true)
  })

  it('has no time limit while data keeps arriving', async () => {
    vi.useFakeTimers()
    const file = archive()
    stubApi({ [THING]: file.reply })

    const download = apiDownload('/api/thing')
    for (let part = 0; part < 3; part += 1) {
      await vi.advanceTimersByTimeAsync(DOWNLOAD_STALL_MS - 1)
      file.send(2)
    }
    await vi.advanceTimersByTimeAsync(DOWNLOAD_STALL_MS - 1)
    file.end()

    expect((await download).blob.size).toBe(6)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('passes the abort of the caller on to the request', async () => {
    stubApi({ [THING]: zip() })
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    const caller = new AbortController()

    const download = apiDownload('/api/thing', { signal: caller.signal })
    caller.abort()
    await download.catch(() => undefined)

    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true)
  })

  it('does not report an abort as an error of the API', async () => {
    const abort = new DOMException('aborted', 'AbortError')
    stubApi({
      [THING]: () =>
        new Response(new ReadableStream({ start: (body) => body.error(abort) }), {
          headers: { 'Content-Type': 'application/zip' },
        }),
    })

    await expect(apiDownload('/api/thing')).rejects.toBe(abort)
  })

  it('maps a failure like any request', async () => {
    stubApi({ [THING]: status(500) })

    await expect(apiDownload('/api/thing')).rejects.toMatchObject({ kind: 'server' })
  })

  it('renews the access then asks again', async () => {
    const { calls } = stubApi({
      [THING]: once(status(401), zip()),
      [REFRESH]: status(204),
    })

    await expect(apiDownload('/api/thing')).resolves.toMatchObject({
      filename: 'export-2026-12-22.zip',
    })
    expect(calls).toEqual([THING, REFRESH, THING])
  })
})

describe('the code and the file of a refusal', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each([400, 409, 413, 503])('are read from a %i', async (code) => {
    stubApi({
      [THING]: () =>
        Response.json({ error: 'no', code: 'hidden_file', file: '.env' }, { status: code }),
    })

    await expect(apiRequest('/api/thing')).rejects.toMatchObject({
      status: code,
      code: 'hidden_file',
      file: '.env',
    })
  })

  it('are left out when they are not text', async () => {
    stubApi({ [THING]: () => Response.json({ code: 4, file: ['a'] }, { status: 400 }) })

    const error = (await apiRequest('/api/thing').catch((caught: unknown) => caught)) as ApiError

    expect(error.code).toBeUndefined()
    expect(error.file).toBeUndefined()
  })
})

describe('apiUpload', () => {
  const UPLOAD = 'PUT /api/thing'
  const form = new FormData()

  async function start(options: Partial<Parameters<typeof apiUpload>[1]> = {}, replies = {}) {
    const { calls } = stubApi(replies)
    const uploads = stubXhr(calls)
    const result = apiUpload('/api/thing', { method: 'PUT', form, ...options })
    result.catch(() => undefined)
    await new Promise<void>((resolve) => queueMicrotask(resolve))
    return { calls, uploads, result }
  }

  const withFile = () => {
    const body = new FormData()
    body.append('project', '{}')
    body.append('file', new File(['PK'], 'game.zip'))
    return body
  }
  const breakFiles = () =>
    vi
      .spyOn(Blob.prototype, 'arrayBuffer')
      .mockRejectedValue(new DOMException('The file changed', 'NotReadableError'))

  afterEach(() => {
    unsubscribe?.()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('sends the form, telling how far it has gone, and returns the answer', async () => {
    const onProgress = vi.fn()
    const onSent = vi.fn()
    const { uploads, result } = await start({ onProgress, onSent })

    uploads[0].progress(3, 9)
    uploads[0].sent()
    await uploads[0].respond(200, { value: 1 })

    await expect(result).resolves.toEqual({ value: 1 })
    expect(uploads[0].form).toBe(form)
    expect(onProgress).toHaveBeenCalledExactlyOnceWith(3, 9)
    expect(onSent).toHaveBeenCalledOnce()
  })

  it('refreshes the session on a 401, then sends the form again', async () => {
    const { calls, uploads, result } = await start({}, { [REFRESH]: status(204) })

    await uploads[0].respond(401)
    await vi.waitFor(() => expect(uploads).toHaveLength(2))
    await uploads[1].respond(201, { value: 2 })

    await expect(result).resolves.toEqual({ value: 2 })
    expect(calls).toEqual([UPLOAD, REFRESH, UPLOAD])
  })

  it('declares the session lost when it cannot be refreshed', async () => {
    const lost = listen()
    const { uploads, result } = await start({}, { [REFRESH]: status(401) })

    await uploads[0].respond(401)

    await expect(result).rejects.toMatchObject({ kind: 'unauthorized' })
    expect(lost).toHaveBeenCalledOnce()
  })

  it('closes the connection when the caller aborts', async () => {
    const caller = new AbortController()
    const { uploads, result } = await start({ signal: caller.signal })

    caller.abort()

    await expect(result).rejects.toMatchObject({ name: 'AbortError' })
    expect(uploads[0].aborted).toBe(true)
  })

  it('sends nothing for a caller that has already aborted', async () => {
    const caller = new AbortController()
    caller.abort()

    const { calls, result } = await start({ signal: caller.signal })

    await expect(result).rejects.toMatchObject({ name: 'AbortError' })
    expect(calls).toEqual([])
  })

  it('reports a network failure', async () => {
    const { uploads, result } = await start()

    await uploads[0].fail()

    await expect(result).rejects.toMatchObject({ kind: 'network' })
  })

  it.each([
    [413, 'tooLarge', { code: 'archive_too_large', field: 'file' }],
    [503, 'server', { code: 'upload_expired' }],
    [409, 'unexpected', { code: 'storage_limit_reached' }],
  ])('maps a %i like any request', async (code, kind, body) => {
    const { uploads, result } = await start()

    await uploads[0].respond(code, { error: 'no', ...body })

    await expect(result).rejects.toMatchObject({ kind, status: code, ...body })
  })

  it('reads the delay of a rate limit from the headers', async () => {
    const { uploads, result } = await start()

    await uploads[0].respond(429, undefined, { 'Retry-After': '17' })

    await expect(result).rejects.toMatchObject({ retryAfterSeconds: 17 })
  })

  it('reports a successful answer that is not JSON', async () => {
    const { uploads, result } = await start()

    await uploads[0].respond(200)

    await expect(result).rejects.toMatchObject({ kind: 'unexpected', status: 200 })
  })

  it('gives up when nothing moves while sending', async () => {
    vi.useFakeTimers()
    const failed = vi.fn()
    const { uploads, result } = await start()
    result.catch(failed)

    await vi.advanceTimersByTimeAsync(UPLOAD_STALL_MS - 1)
    uploads[0].progress(1, 9)
    await vi.advanceTimersByTimeAsync(UPLOAD_STALL_MS - 1)
    expect(failed).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)

    expect(failed).toHaveBeenCalledWith(expect.objectContaining({ kind: 'network' }))
    expect(uploads[0].aborted).toBe(true)
  })

  it('waits for the answer as long as it takes once everything is sent', async () => {
    vi.useFakeTimers()
    const { uploads, result } = await start()

    uploads[0].sent()
    await vi.advanceTimersByTimeAsync(UPLOAD_STALL_MS * 10)
    await uploads[0].respond(200, { value: 1 })

    await expect(result).resolves.toEqual({ value: 1 })
    expect(uploads[0].aborted).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('sends nothing when the file can no longer be read', async () => {
    breakFiles()

    const { calls, result } = await start({ form: withFile() })

    await expect(result).rejects.toBeInstanceOf(UnreadableFileError)
    expect(calls).toEqual([])
  })

  it('blames the file when it stopped being readable during a send that failed', async () => {
    const { uploads, result } = await start({ form: withFile() })
    await vi.waitFor(() => expect(uploads).toHaveLength(1))

    breakFiles()
    await uploads[0].fail()

    await expect(result).rejects.toBeInstanceOf(UnreadableFileError)
  })

  it.each([
    ['a file still readable', false],
    ['a failure once everything is sent', true],
  ])('reports a network failure for %s', async (_, everythingSent) => {
    const { uploads, result } = await start({ form: withFile() })
    await vi.waitFor(() => expect(uploads).toHaveLength(1))

    if (everythingSent) {
      uploads[0].sent()
      breakFiles()
    }
    await uploads[0].fail()

    await expect(result).rejects.toMatchObject({ kind: 'network' })
  })
})
