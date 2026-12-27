export interface BugsinkDsn {
  endpoint: string;
  publicKey: string;
}

const PUBLIC_KEY = /^[A-Za-z0-9]{1,64}$/;
const PROJECT_ID = /^\d+$/;

export function parseBugsinkDsn(value: string): BugsinkDsn | null {
  const url = URL.parse(value);
  if (
    !url ||
    (url.protocol !== 'http:' && url.protocol !== 'https:') ||
    !PUBLIC_KEY.test(url.username)
  ) {
    return null;
  }
  const segments = url.pathname.split('/');
  const project = segments.pop()!;
  return PROJECT_ID.test(project)
    ? {
        endpoint: `${url.origin}${segments.join('/')}/api/${project}/envelope/`,
        publicKey: url.username,
      }
    : null;
}
