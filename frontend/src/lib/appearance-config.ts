import {
  COLOR_NAMES,
  FONT_ROLES,
  OPTIONAL_PAGES,
  SCHEMES,
  type ColorName,
  type PortfolioConfig,
  type Scheme,
  type TemplateDefaults,
} from '#api/portfolio'
import { isHexColor } from '#lib/contrast'

const KEY_ORDER: string[] = [
  'version',
  'mode',
  'colors',
  'fonts',
  'pages',
  'achievements',
  ...SCHEMES,
  ...COLOR_NAMES,
  ...FONT_ROLES,
  ...OPTIONAL_PAGES,
]

function rank(key: string) {
  const index = KEY_ORDER.indexOf(key)
  return index === -1 ? KEY_ORDER.length : index
}

function tidy(value: unknown): unknown {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return value
  }
  const entries = Object.entries(value)
    .map(([key, child]) => [key, tidy(child)] as const)
    .filter(([, child]) => child !== undefined)
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
  return entries.length > 0 ? Object.fromEntries(entries) : undefined
}

export function normalizeConfig({ pages, achievements, ...rest }: PortfolioConfig) {
  return tidy({
    ...rest,
    version: 1,
    pages: pages && Object.fromEntries(Object.entries(pages).filter(([, shown]) => shown !== true)),
    achievements: achievements === false ? undefined : achievements,
  }) as PortfolioConfig
}

export function isSameConfig(first: PortfolioConfig, second: PortfolioConfig) {
  return JSON.stringify(normalizeConfig(first)) === JSON.stringify(normalizeConfig(second))
}

export function effectiveTheme(
  defaults: TemplateDefaults,
  { mode, colors, fonts }: PortfolioConfig,
): TemplateDefaults {
  return {
    mode: mode ?? defaults.mode,
    colors: {
      light: { ...defaults.colors.light, ...colors?.light },
      dark: { ...defaults.colors.dark, ...colors?.dark },
    },
    fonts: { ...defaults.fonts, ...fonts },
  }
}

export function resetToTemplate(config: PortfolioConfig) {
  return normalizeConfig({ ...config, mode: undefined, colors: undefined, fonts: undefined })
}

export const colorKey = (scheme: Scheme, name: ColorName) => `colors.${scheme}.${name}`

export function findInvalidColors({ colors }: PortfolioConfig) {
  return SCHEMES.flatMap((scheme) =>
    COLOR_NAMES.filter((name) => {
      const value = colors?.[scheme]?.[name]
      return value !== undefined && !isHexColor(value)
    }).map((name) => colorKey(scheme, name)),
  )
}
