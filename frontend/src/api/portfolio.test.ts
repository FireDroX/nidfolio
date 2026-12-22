import { afterEach, describe, expect, it, vi } from 'vitest'
import { PORTFOLIO, status, stubApi } from '../test/api'
import { checkUsername, getPortfolio } from './portfolio'

describe('portfolio API', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns the portfolio of the account', async () => {
    stubApi({})

    await expect(getPortfolio()).resolves.toEqual(PORTFOLIO)
  })

  it('returns null when the account has none', async () => {
    stubApi({ 'GET /api/portfolio': status(404) })

    await expect(getPortfolio()).resolves.toBeNull()
  })

  it('reports any other failure', async () => {
    stubApi({ 'GET /api/portfolio': status(500) })

    await expect(getPortfolio()).rejects.toMatchObject({ kind: 'server' })
  })

  it('encodes the checked username', async () => {
    const call = 'GET /api/portfolio/username-availability?username=a%26b%20%23c'
    const { calls } = stubApi({ [call]: () => Response.json({ status: 'invalid' }) })

    await checkUsername('a&b #c', new AbortController().signal)

    expect(calls).toEqual([call])
  })
})
