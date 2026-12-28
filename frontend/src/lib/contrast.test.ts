import { describe, expect, it } from 'vitest'
import type { TemplateDefaults } from '#api/portfolio'
import { MINIMAL } from '../test/api'
import { contrastRatio, findLowContrasts, isHexColor } from './contrast'

const themes = import.meta.glob<TemplateDefaults>('../../../templates/*/theme.json', {
  eager: true,
  import: 'default',
})

const { colors } = MINIMAL.defaults
const signature = themes['../../../templates/signature/theme.json'].colors
const weak = { ...signature, light: { ...signature.light, accent: '#80674d' } }

const withLight = (changes: Partial<(typeof colors)['light']>) => ({
  ...colors,
  light: { ...colors.light, ...changes },
})

describe('contrastRatio', () => {
  it.each([
    ['#000000', '#ffffff', 21],
    ['#ffffff', '#ffffff', 1],
    ['#777777', '#ffffff', 4.48],
    ['#767676', '#ffffff', 4.54],
    ['#ff0000', '#ffffff', 4],
  ])('of %s on %s is about %d, in either order', (first, second, ratio) => {
    expect(contrastRatio(first, second)).toBeCloseTo(ratio, 2)
    expect(contrastRatio(second, first)).toBeCloseTo(ratio, 2)
  })
})

describe('isHexColor', () => {
  it.each(['#000000', '#1a2b3c'])('accepts %s', (value) => {
    expect(isHexColor(value)).toBe(true)
  })

  it.each(['', '#abc', '1a2b3c', '#1A2B3C', '#1a2b3g', '#1a2b3c4'])('refuses %j', (value) => {
    expect(isHexColor(value)).toBe(false)
  })
})

describe('findLowContrasts', () => {
  it.each(Object.entries(themes))('measures every pair of %s', (path, theme) => {
    const found = findLowContrasts(theme.colors, 'auto').map(
      ({ scheme, text, background }) => `${scheme} ${text} ${background}`,
    )

    expect(found, path).toEqual([])
  })

  it.each(Object.entries(themes))('reports nothing in the untouched %s', (_, theme) => {
    expect(findLowContrasts(theme.colors, 'auto', structuredClone(theme.colors))).toEqual([])
  })

  it('reports nothing in an untouched pair that is insufficient', () => {
    expect(findLowContrasts(weak, 'light')).toHaveLength(1)
    expect(findLowContrasts(weak, 'light', structuredClone(weak))).toEqual([])
  })

  it('reads the themes of the repository', () => {
    expect(Object.keys(themes).length).toBeGreaterThanOrEqual(2)
  })

  it.each([
    ['ink', ['bg', 'surface']],
    ['muted', ['bg', 'surface']],
    ['accent', ['bg', 'surface']],
  ] as const)('checks %s against %j', (text, backgrounds) => {
    const found = findLowContrasts(withLight({ [text]: '#ffffff' }), 'light')

    expect(found.map((pair) => [pair.scheme, pair.text, pair.background])).toEqual(
      backgrounds.map((background) => ['light', text, background]),
    )
  })

  it('reports the accent on the card background', () => {
    const chosen = {
      ...signature,
      light: {
        bg: '#ffffff',
        surface: '#a0a0a0',
        ink: '#000000',
        muted: '#000000',
        accent: '#0000ff',
      },
    }

    const found = findLowContrasts(chosen, 'light', signature)

    expect(found).toEqual([
      { scheme: 'light', text: 'accent', background: 'surface', ratio: expect.closeTo(3.29, 2) },
    ])
  })

  it.each([
    ['accent', '#81674d'],
    ['surface', '#e5e5e5'],
  ])('reports an insufficient default pair once its %s changes', (name, value) => {
    const chosen = { ...weak, light: { ...weak.light, [name]: value } }

    const found = findLowContrasts(chosen, 'light', weak)

    expect(found.map((pair) => [pair.text, pair.background])).toEqual([['accent', 'surface']])
  })

  it('reports the ratio of an insufficient pair', () => {
    const [first] = findLowContrasts(withLight({ ink: '#ffffff' }), 'light')

    expect(first.ratio).toBe(1)
  })

  it('only looks at the palettes the mode renders', () => {
    const palettes = withLight({ ink: '#ffffff' })

    expect(findLowContrasts(palettes, 'auto')).toHaveLength(2)
    expect(findLowContrasts(palettes, 'light')).toHaveLength(2)
    expect(findLowContrasts(palettes, 'dark')).toEqual([])
  })

  it('skips a pair with an invalid colour', () => {
    expect(findLowContrasts(withLight({ ink: '#fff' }), 'light')).toEqual([])
  })
})
