import type { Link } from '../../portfolios/entities/link.entity.js';

const HOST_ICONS: Record<string, string> = {
  'github.com': 'github',
  'linkedin.com': 'linkedin',
  'fiverr.com': 'fiverr',
  'ko-fi.com': 'kofi',
};
const KIND_ICONS: Partial<Record<Link['kind'], string>> = {
  github: 'github',
  linkedin: 'linkedin',
};
const GITHUB_LOGIN = /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i;

export function httpsUrl(value: string | null): string | null {
  return value !== null && URL.parse(value)?.protocol === 'https:'
    ? value
    : null;
}

export function displayUrl(url: string): string {
  return url.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '');
}

export function linkIcon({ kind, url }: Pick<Link, 'kind' | 'url'>): string {
  const hostname = URL.parse(url)?.hostname ?? '';
  const host = Object.keys(HOST_ICONS).find(
    (name) => hostname === name || hostname.endsWith(`.${name}`),
  );
  return host ? HOST_ICONS[host] : (KIND_ICONS[kind] ?? 'link');
}

export function readGithubLogin(url: string | null): string | null {
  const parsed = url === null ? null : URL.parse(url);
  const login = parsed?.pathname.split('/')[1] ?? '';
  return parsed?.hostname === 'github.com' && GITHUB_LOGIN.test(login)
    ? login
    : null;
}
