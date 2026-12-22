const MAX_REDIRECT_LENGTH = 512

export function safeRedirect(value: unknown): string {
  if (
    typeof value !== 'string' ||
    value.length > MAX_REDIRECT_LENGTH ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    /[\\\p{Cc}]/u.test(value)
  ) {
    return '/'
  }
  const { origin } = window.location
  const url = new URL(value, origin)
  const isDashboardPage =
    url.origin === origin &&
    !url.pathname.startsWith('//') &&
    !/^\/api(\/|$)/.test(url.pathname) &&
    !/^\/login(\/|$)/i.test(url.pathname)
  return isDashboardPage ? `${url.pathname}${url.search}${url.hash}` : '/'
}
