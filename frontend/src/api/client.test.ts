import { afterEach, describe, expect, it, vi } from 'vitest'
import { offline, status, stubApi, type Reply } from '../test/api'
import { ApiError, apiRequest, onSessionLost } from './client'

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

  it.each([
    [400, 'unexpected'],
    [403, 'forbidden'],
    [404, 'notFound'],
    [429, 'rateLimited'],
    [500, 'server'],
    [503, 'server'],
  ])('turns a %i into a %s error', async (code, kind) => {
    stubApi({ [THING]: status(code) })

    await expect(apiRequest('/api/thing')).rejects.toMatchObject({ kind, status: code })
  })

  it.each<[Record<string, string>, number | undefined]>([
    [{ 'Retry-After': '30' }, 30],
    [{ 'Retry-After-signIn': '12' }, 12],
    [{ 'Retry-After-usernameCheck': '41' }, 41],
    [{ 'Retry-After': 'later' }, undefined],
    [{}, undefined],
  ])('reads the delay of a 429 from %o', async (headers, retryAfterSeconds) => {
    stubApi({ [THING]: status(429, headers) })

    await expect(apiRequest('/api/thing')).rejects.toMatchObject({ retryAfterSeconds })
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
