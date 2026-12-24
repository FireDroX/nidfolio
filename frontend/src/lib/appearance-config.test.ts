import { describe, expect, it } from 'vitest'
import type { PortfolioConfig } from '#api/portfolio'
import { MINIMAL } from '../test/api'
import {
  effectiveTheme,
  findInvalidColors,
  isSameConfig,
  normalizeConfig,
  resetToTemplate,
} from './appearance-config'

const FULL: PortfolioConfig = {
  achievements: true,
  pages: { contact: false, about: false },
  fonts: { text: 'dm-mono', display: 'inter' },
  colors: { dark: { accent: '#112233' }, light: { ink: '#000000', bg: '#ffffff' } },
  mode: 'dark',
  version: 1,
}

describe('normalizeConfig', () => {
  it('writes the keys in one order', () => {
    expect(JSON.stringify(normalizeConfig(FULL))).toBe(
      '{"version":1,"mode":"dark","colors":{"light":{"bg":"#ffffff","ink":"#000000"},"dark":{"accent":"#112233"}},"fonts":{"display":"inter","text":"dm-mono"},"pages":{"about":false,"contact":false},"achievements":true}',
    )
  })

  it('drops what says nothing', () => {
    expect(
      normalizeConfig({
        version: 1,
        mode: undefined,
        colors: { light: { bg: undefined }, dark: {} },
        fonts: {},
        pages: { about: true, projects: true },
        achievements: false,
      }),
    ).toStrictEqual({ version: 1 })
  })

  it('keeps a colour being typed, and keys it does not know', () => {
    const config = { version: 1, colors: { light: { bg: '' } }, later: { kept: 1 } }

    expect(normalizeConfig(config as PortfolioConfig)).toStrictEqual(config)
  })
})

describe('isSameConfig', () => {
  it('ignores the order of the keys and the default values', () => {
    expect(isSameConfig({ version: 1 }, { pages: { about: true }, version: 1 })).toBe(true)
  })

  it('sees a change', () => {
    expect(isSameConfig({ version: 1 }, { version: 1, pages: { about: false } })).toBe(false)
  })
})

describe('effectiveTheme', () => {
  it('is the template without any setting', () => {
    expect(effectiveTheme(MINIMAL.defaults, { version: 1 })).toEqual(MINIMAL.defaults)
  })

  it('overrides only what is set', () => {
    const theme = effectiveTheme(MINIMAL.defaults, {
      version: 1,
      mode: 'light',
      colors: { light: { bg: '#eeeeee' } },
      fonts: { display: 'dm-mono' },
    })

    expect(theme.mode).toBe('light')
    expect(theme.colors.light).toEqual({ ...MINIMAL.defaults.colors.light, bg: '#eeeeee' })
    expect(theme.colors.dark).toEqual(MINIMAL.defaults.colors.dark)
    expect(theme.fonts).toEqual({ display: 'dm-mono', text: 'inter' })
  })
})

describe('resetToTemplate', () => {
  it('keeps the hidden pages and the achievements', () => {
    expect(resetToTemplate(FULL)).toStrictEqual({
      version: 1,
      pages: { about: false, contact: false },
      achievements: true,
    })
  })
})

describe('findInvalidColors', () => {
  it('names each colour that is not a code', () => {
    expect(
      findInvalidColors({
        version: 1,
        colors: { light: { bg: '#fff', ink: '#000000' }, dark: { accent: '' } },
      }),
    ).toEqual(['colors.light.bg', 'colors.dark.accent'])
  })
})
