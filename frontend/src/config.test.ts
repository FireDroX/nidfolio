import { afterEach, describe, expect, it, vi } from 'vitest'

async function addressWith(origin: string) {
  vi.stubEnv('VITE_SITE_ORIGIN', origin)
  vi.resetModules()
  const { portfolioAddress } = await import('./config')
  return portfolioAddress('ada')
}

describe('portfolioAddress', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it.each(['https://one.example.test', 'https://one.example.test/'])(
    'joins the configured origin %s and the username with one slash',
    async (origin) => {
      await expect(addressWith(origin)).resolves.toBe('https://one.example.test/ada')
    },
  )
})
