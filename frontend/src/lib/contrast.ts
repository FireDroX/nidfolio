import type { ColorName, Palette, Scheme, ThemeMode } from '#api/portfolio'

const CONTRAST_MINIMUM = 4.5

const PAIRS: [ColorName, ColorName][] = [
  ['ink', 'bg'],
  ['ink', 'surface'],
  ['muted', 'bg'],
  ['muted', 'surface'],
  ['accent', 'bg'],
  ['accent', 'surface'],
]

export interface LowContrast {
  scheme: Scheme
  text: ColorName
  background: ColorName
  ratio: number
}

export const isHexColor = (value: string) => /^#[0-9a-f]{6}$/.test(value)

function luminance(color: string) {
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(color.slice(start, start + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

export function contrastRatio(first: string, second: string) {
  const [darker, lighter] = [luminance(first), luminance(second)].sort((a, b) => a - b)
  return (lighter + 0.05) / (darker + 0.05)
}

export function findLowContrasts(
  colors: Record<Scheme, Palette>,
  mode: ThemeMode,
  untouched?: Record<Scheme, Palette>,
): LowContrast[] {
  const schemes: Scheme[] = mode === 'auto' ? ['light', 'dark'] : [mode]
  return schemes.flatMap((scheme) =>
    PAIRS.flatMap(([text, background]) => {
      const palette = colors[scheme]
      const chosen = [text, background].some(
        (name) => palette[name] !== untouched?.[scheme][name],
      )
      if (!chosen || !isHexColor(palette[text]) || !isHexColor(palette[background])) {
        return []
      }
      const ratio = contrastRatio(palette[text], palette[background])
      return ratio < CONTRAST_MINIMUM ? [{ scheme, text, background, ratio }] : []
    }),
  )
}
