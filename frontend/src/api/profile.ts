import { apiBlob, apiRequest } from './client'

export const LOCALES = ['fr', 'en'] as const
export const LOOKING_FOR = ['internship', 'apprenticeship', 'job', 'freelance'] as const
export const LINK_KINDS = ['github', 'linkedin', 'website', 'other'] as const
export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const
export const MAX_AVATAR_BYTES = 10 * 1024 * 1024

export type Locale = (typeof LOCALES)[number]
export type LookingFor = (typeof LOOKING_FOR)[number]
export type LinkKind = (typeof LINK_KINDS)[number]
export type TranslatedText = Record<Locale, string | null>

export interface Availability {
  lookingFor: LookingFor
  availableFrom: string | null
  durationMonths: number | null
}

export interface ProfileLink {
  kind: LinkKind
  label: string
  url: string
}

export interface Profile {
  displayName: string
  headline: TranslatedText
  bio: TranslatedText
  about: TranslatedText
  location: string | null
  contactEmail: string | null
  defaultLocale: Locale
  availability: Availability | null
  links: ProfileLink[]
  hasAvatar: boolean
}

export interface ProfilePatch {
  displayName?: string
  headline?: Partial<TranslatedText>
  bio?: Partial<TranslatedText>
  about?: Partial<TranslatedText>
  location?: string | null
  contactEmail?: string | null
}

export function getProfile(signal: AbortSignal): Promise<Profile> {
  return apiRequest<Profile>('/api/portfolio/profile', { signal })
}

export function updateProfile(patch: ProfilePatch): Promise<Profile> {
  return apiRequest<Profile>('/api/portfolio/profile', { method: 'PATCH', body: patch })
}

export function saveAvailability(availability: Availability | null): Promise<Profile> {
  return apiRequest<Profile>(
    '/api/portfolio/availability',
    availability ? { method: 'PUT', body: availability } : { method: 'DELETE' },
  )
}

export function saveLinks(links: ProfileLink[]): Promise<Profile> {
  return apiRequest<Profile>('/api/portfolio/links', { method: 'PUT', body: { links } })
}

export function getAvatar(signal: AbortSignal): Promise<Blob> {
  return apiBlob('/api/portfolio/avatar', { signal })
}

export function saveAvatar(file: File): Promise<void> {
  const body = new FormData()
  body.append('file', file)
  return apiRequest<void>('/api/portfolio/avatar', { method: 'PUT', body })
}

export function removeAvatar(): Promise<void> {
  return apiRequest<void>('/api/portfolio/avatar', { method: 'DELETE' })
}
