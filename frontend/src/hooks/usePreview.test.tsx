import { act, renderHook } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppearanceSettings } from '#api/appearance'
import { deferred, status, stubApi, type Reply } from '../test/api'
import { PREVIEW_DEBOUNCE_MS, usePreview } from './usePreview'

const PREVIEW = 'POST /api/portfolio/preview'
const TTL = 15 * 60 * 1000
const NOW = Date.parse('2026-12-24T12:00:00Z')

const settings = (changes: Partial<AppearanceSettings['config']> = {}): AppearanceSettings => ({
  template: 'minimal',
  config: { version: 1, ...changes },
})

const body = (token: string, expiresAt = NOW + TTL) => ({
  url: `https://sites.example.test/_preview/${token}`,
  expiresAt: new Date(expiresAt).toISOString(),
})

const reply =
  (token: string, expiresAt?: number): Reply =>
  () =>
    Response.json(body(token, expiresAt), { status: 201 })

const urlOf = (token: string) => body(token).url

const advance = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms))

interface Props {
  current: AppearanceSettings
  enabled?: boolean
  valid?: boolean
}

function start(first: Reply, initial: Props = { current: settings() }) {
  const api = stubApi({ [PREVIEW]: first })
  const onNotFound = vi.fn(async () => null)
  const hook = renderHook(
    ({ current, enabled = true, valid = true }: Props) =>
      usePreview(current, { enabled, valid, onNotFound }),
    { initialProps: initial, wrapper: StrictMode },
  )
  const change = (props: Props) => hook.rerender(props)
  return { ...api, onNotFound, change, result: hook.result }
}

describe('usePreview', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('creates one preview at once', async () => {
    const { calls, bodies, result } = start(reply('one'))
    expect(result.current.status).toBe('loading')

    await advance()

    expect(calls).toEqual([PREVIEW])
    expect(bodies).toEqual([settings()])
    expect(result.current).toMatchObject({ status: 'ready', url: urlOf('one') })
  })

  it('creates one preview for quick changes, keeping the old one meanwhile', async () => {
    const { calls, bodies, replies, change, result } = start(reply('one'))
    await advance()
    replies[PREVIEW] = reply('two')

    for (const mode of ['dark', 'light', 'auto'] as const) {
      change({ current: settings({ mode }) })
      await advance(PREVIEW_DEBOUNCE_MS - 1)
    }
    expect(calls).toHaveLength(1)
    expect(result.current).toMatchObject({ status: 'loading', url: urlOf('one') })

    await advance(1)

    expect(calls).toHaveLength(2)
    expect(bodies[1]).toEqual(settings({ mode: 'auto' }))
    expect(result.current).toMatchObject({ status: 'ready', url: urlOf('two') })
  })

  it('creates nothing when the change is undone before being sent', async () => {
    const { calls, change, result } = start(reply('one'))
    await advance()

    change({ current: settings({ mode: 'dark' }) })
    change({ current: settings() })
    await advance(PREVIEW_DEBOUNCE_MS)

    expect(calls).toHaveLength(1)
    expect(result.current.status).toBe('ready')
  })

  it('creates nothing for the same content in another object', async () => {
    const { calls, change } = start(reply('one'), { current: settings({ mode: 'dark' }) })
    await advance()

    change({ current: settings({ mode: 'dark', pages: { about: true }, achievements: false }) })
    await advance(PREVIEW_DEBOUNCE_MS)

    expect(calls).toHaveLength(1)
  })

  it('never lets a late reply replace a newer one', async () => {
    const slow = deferred()
    const { replies, change, result } = start(slow.reply)
    await advance()
    replies[PREVIEW] = reply('newer')

    change({ current: settings({ mode: 'dark' }) })
    await advance(PREVIEW_DEBOUNCE_MS)
    slow.resolve(Response.json(body('older'), { status: 201 }))
    await advance()

    expect(result.current).toMatchObject({ status: 'ready', url: urlOf('newer') })
  })

  it('asks for nothing while a colour is invalid', async () => {
    const { calls, change, result } = start(reply('one'))
    await advance()

    change({ current: settings({ colors: { light: { bg: '#f' } } }), valid: false })
    await advance(PREVIEW_DEBOUNCE_MS)

    expect(calls).toHaveLength(1)
    expect(result.current).toMatchObject({ status: 'ready', url: urlOf('one') })
  })

  it('asks for nothing when disabled', async () => {
    const { calls } = start(reply('one'), { current: settings(), enabled: false })

    await advance(PREVIEW_DEBOUNCE_MS)

    expect(calls).toEqual([])
  })

  it('expires at the date of the server, until reloaded', async () => {
    const { calls, replies, result } = start(reply('one'))
    await advance()

    await advance(TTL - 1)
    expect(result.current.status).toBe('ready')
    await advance(1)
    expect(result.current.status).toBe('expired')

    replies[PREVIEW] = reply('two', NOW + 2 * TTL)
    act(() => result.current.reload())
    expect(result.current.status).toBe('loading')
    await advance()

    expect(calls).toHaveLength(2)
    expect(result.current).toMatchObject({ status: 'ready', url: urlOf('two') })
  })

  it('notices an expiry when the tab is shown again', async () => {
    const { result } = start(reply('one'))
    await advance()
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    expect(result.current.status).toBe('ready')

    vi.setSystemTime(NOW + TTL)
    act(() => void document.dispatchEvent(new Event('visibilitychange')))

    expect(result.current.status).toBe('expired')
  })

  it('does not trust a date already past when received', async () => {
    const { result } = start(reply('one', NOW - 1000))

    await advance(TTL)

    expect(result.current.status).toBe('ready')
  })

  it('reports a failure, then tries again on demand', async () => {
    const { bodies, replies, onNotFound, result } = start(status(500), {
      current: settings({ mode: 'dark' }),
    })
    await advance()
    expect(result.current.status).toBe('error')
    expect(result.current.error?.kind).toBe('server')
    expect(onNotFound).not.toHaveBeenCalled()

    replies[PREVIEW] = reply('one')
    act(() => result.current.reload())
    await advance()

    expect(bodies[1]).toEqual(settings({ mode: 'dark' }))
    expect(result.current).toMatchObject({ status: 'ready', url: urlOf('one') })
    expect(result.current.error).toBeUndefined()
  })

  it('has the portfolio read again on a 404', async () => {
    const { onNotFound, result } = start(status(404))

    await advance()

    expect(result.current.status).toBe('error')
    expect(onNotFound).toHaveBeenCalledTimes(1)
  })
})
