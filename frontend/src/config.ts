export const APP_NAME = import.meta.env.VITE_APP_NAME
export const SITE_ORIGIN = import.meta.env.VITE_SITE_ORIGIN

function siteAddress(path: string) {
  return `${SITE_ORIGIN.replace(/\/+$/, '')}/${path}`
}

export function portfolioAddress(username: string) {
  return siteAddress(username)
}

export function projectAddress(username: string, slug: string) {
  return siteAddress(`${encodeURIComponent(username)}/projects/${encodeURIComponent(slug)}`)
}

export const LEGAL_PAGES = ['legal', 'privacy', 'terms'] as const

export function legalAddress(page: (typeof LEGAL_PAGES)[number], language: 'fr' | 'en' = 'fr') {
  return siteAddress(`${page}?lang=${language}`)
}
