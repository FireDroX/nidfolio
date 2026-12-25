import { afterEach, describe, expect, it, vi } from 'vitest'

async function configWith(origin: string) {
  vi.stubEnv('VITE_SITE_ORIGIN', origin)
  vi.resetModules()
  return import('./config')
}

describe('addresses of the portfolio site', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it.each(['https://one.example.test', 'https://one.example.test/'])(
    'joins the configured origin %s and the username with one slash',
    async (origin) => {
      const { portfolioAddress } = await configWith(origin)

      expect(portfolioAddress('ada')).toBe('https://one.example.test/ada')
    },
  )

  it.each(['https://one.example.test', 'https://one.example.test/'])(
    'leads to a project page of %s',
    async (origin) => {
      const { projectAddress } = await configWith(origin)

      expect(projectAddress('ada', 'game')).toBe('https://one.example.test/ada/projects/game')
    },
  )

  it('keeps each segment of a project address inside its own segment', async () => {
    const { projectAddress } = await configWith('https://one.example.test')

    expect(projectAddress('a/../b', 'game?x=1#y')).toBe(
      'https://one.example.test/a%2F..%2Fb/projects/game%3Fx%3D1%23y',
    )
  })

  it.each(['https://one.example.test', 'https://one.example.test/'])(
    'leads to the French legal pages of %s',
    async (origin) => {
      const { LEGAL_PAGES, legalAddress } = await configWith(origin)

      expect(LEGAL_PAGES.map((page) => legalAddress(page))).toEqual([
        'https://one.example.test/legal?lang=fr',
        'https://one.example.test/privacy?lang=fr',
        'https://one.example.test/terms?lang=fr',
      ])
      expect(legalAddress('privacy', 'en')).toBe('https://one.example.test/privacy?lang=en')
    },
  )
})
