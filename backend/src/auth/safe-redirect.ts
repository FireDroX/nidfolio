const MAX_REDIRECT_LENGTH = 512;

export function safeRedirect(value: unknown, appOrigin: string): string {
  const home = new URL('/', appOrigin).href;
  if (
    typeof value !== 'string' ||
    value.length > MAX_REDIRECT_LENGTH ||
    !value.startsWith('/') ||
    /[\\\p{Cc}]/u.test(value)
  ) {
    return home;
  }
  const url = URL.parse(value, appOrigin);
  const isInternalPage =
    url !== null &&
    url.origin === appOrigin &&
    !url.pathname.startsWith('//') &&
    !/^\/api(\/|$)/.test(url.pathname);
  return isInternalPage ? url.href : home;
}
