import { ApiError, apiRequest } from './client'

export const THEME_MODES = ['auto', 'light', 'dark'] as const
export const THEME_FONTS = [
  'urbanist',
  'inter',
  'dm-mono',
  'figtree',
  'familjen-grotesk',
] as const
export const FONT_ROLES = ['display', 'text'] as const
export const SCHEMES = ['light', 'dark'] as const
export const COLOR_NAMES = ['bg', 'surface', 'ink', 'muted', 'accent'] as const
export const OPTIONAL_PAGES = ['about', 'projects', 'contact'] as const

export type ThemeMode = (typeof THEME_MODES)[number]
export type ThemeFont = (typeof THEME_FONTS)[number]
export type FontRole = (typeof FONT_ROLES)[number]
export type Scheme = (typeof SCHEMES)[number]
export type ColorName = (typeof COLOR_NAMES)[number]
export type OptionalPage = (typeof OPTIONAL_PAGES)[number]
export type Palette = Record<ColorName, string>

export interface TemplateDefaults {
  mode: ThemeMode
  colors: Record<Scheme, Palette>
  fonts: Record<FontRole, ThemeFont>
}

export interface PortfolioConfig {
  version: 1
  mode?: ThemeMode
  colors?: Partial<Record<Scheme, Partial<Palette>>>
  fonts?: Partial<Record<FontRole, ThemeFont>>
  pages?: Partial<Record<OptionalPage, boolean>>
  achievements?: boolean
}

export interface Template {
  slug: string
  name: string
  defaults: TemplateDefaults
}

export interface Portfolio {
  username: string
  status: 'draft' | 'published' | 'suspended'
  suspensionReason?: string | null
  displayName: string
  headline: Partial<Record<string, string>>
  defaultLocale: string
  url: string
  template: Template
  config: PortfolioConfig
  firstPublishedAt: string | null
}

export type UsernameStatus = 'available' | 'invalid' | 'reserved' | 'taken'

export async function getPortfolio(signal?: AbortSignal): Promise<Portfolio | null> {
  try {
    return await apiRequest<Portfolio>('/api/portfolio', { signal })
  } catch (error) {
    if (error instanceof ApiError && error.kind === 'notFound') {
      return null
    }
    throw error
  }
}

export function checkUsername(
  username: string,
  signal: AbortSignal,
): Promise<{ status: UsernameStatus }> {
  return apiRequest(
    `/api/portfolio/username-availability?username=${encodeURIComponent(username)}`,
    { signal },
  )
}

export function getTemplates(signal: AbortSignal): Promise<Template[]> {
  return apiRequest<Template[]>('/api/templates', { signal })
}

export function createPortfolio(body: {
  username: string
  template: string
  acceptsTerms: true
}): Promise<Portfolio> {
  return apiRequest<Portfolio>('/api/portfolio', { method: 'POST', body })
}
