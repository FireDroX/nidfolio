const PAGE_MAX = 200

export function feedbackPage(pathname: string) {
  const path = pathname.replace(/[\s?#\\\p{C}]/gu, '').replace(/^\/+/, '/')
  return /^\/api(\/|$)/.test(path) ? '/' : [...path].slice(0, PAGE_MAX).join('')
}
