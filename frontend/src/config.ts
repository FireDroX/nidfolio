export const APP_NAME = import.meta.env.VITE_APP_NAME
export const SITE_ORIGIN = import.meta.env.VITE_SITE_ORIGIN

export function portfolioAddress(username: string) {
  return `${SITE_ORIGIN.replace(/\/+$/, '')}/${username}`
}
