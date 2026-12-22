import { afterEach, describe, expect, it, vi } from 'vitest'
import { account, deferred, status, stubApi } from '../test/api'
import { getAccount, signInUrl, signOut } from './auth'
import { onSessionLost } from './client'

describe('auth API', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('signs out only once the refresh in progress is over', async () => {
    const refresh = deferred()
    const { calls, replies } = stubApi({
      'GET /api/auth/me': status(401),
      'POST /api/auth/refresh': refresh.reply,
      'POST /api/auth/logout': status(204),
    })
    const loading = getAccount()
    await vi.waitFor(() => expect(calls).toContain('POST /api/auth/refresh'))
    const signingOut = signOut()
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(calls).not.toContain('POST /api/auth/logout')

    replies['GET /api/auth/me'] = account
    refresh.resolve(new Response(null, { status: 204 }))

    await Promise.all([loading, signingOut])
    expect(calls).toContain('POST /api/auth/logout')
  })

  it('refreshes again after a failed sign-out', async () => {
    const { calls } = stubApi({
      'GET /api/auth/me': status(401),
      'POST /api/auth/refresh': status(204),
      'POST /api/auth/logout': status(500),
    })

    await expect(signOut()).rejects.toMatchObject({ kind: 'server' })
    await expect(getAccount()).rejects.toMatchObject({ kind: 'unauthorized' })

    expect(calls.slice(1)).toEqual([
      'GET /api/auth/me',
      'POST /api/auth/refresh',
      'GET /api/auth/me',
    ])
  })

  it('starts no refresh for a 401 that arrives while signing out', async () => {
    const logout = deferred()
    const lost = vi.fn()
    const unsubscribe = onSessionLost(lost)
    const { calls } = stubApi({
      'GET /api/auth/me': status(401),
      'POST /api/auth/logout': logout.reply,
    })

    const signingOut = signOut()
    await expect(getAccount()).rejects.toMatchObject({ kind: 'unauthorized' })

    expect(calls).not.toContain('POST /api/auth/refresh')
    expect(lost).not.toHaveBeenCalled()
    logout.resolve(new Response(null, { status: 204 }))
    await signingOut
    unsubscribe()
  })

  it('passes the address to come back to when signing in', () => {
    expect(signInUrl('/account?tab=a&b=1#top')).toBe(
      '/api/auth/github?redirect=%2Faccount%3Ftab%3Da%26b%3D1%23top',
    )
  })
})
