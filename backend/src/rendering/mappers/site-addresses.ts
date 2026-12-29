import { EXAMPLE_ROUTE, PREVIEW_ROUTE } from '../../common/variables.global.js';
import type { Locale } from '../../portfolios/entities/localized-text.js';
import type { SitePageKey } from '../interfaces/site-context.interface.js';

export interface SiteAddresses {
  basePath: string;
  avatarPath: string;
  projectImagePath: (publicId: string) => string;
  playerId: (publicId: string) => string;
}

interface PublicPage {
  site: URL;
  username: string;
  pageKey: SitePageKey;
  projectSlug: string | null;
  locale: Locale;
  defaultLocale: Locale;
}

export function pagePath(
  basePath: string,
  pageKey: SitePageKey,
  projectSlug: string | null,
): string {
  if (pageKey === 'home') {
    return basePath;
  }
  return pageKey === 'project'
    ? `${basePath}/projects/${projectSlug}`
    : `${basePath}/${pageKey}`;
}

export function playPath(basePath: string, projectSlug: string): string {
  return `${pagePath(basePath, 'project', projectSlug)}/play`;
}

export function publicPageUrl({
  site,
  username,
  pageKey,
  projectSlug,
  locale,
  defaultLocale,
}: PublicPage): string {
  const { basePath } = publicAddresses(username);
  const url = new URL(pagePath(basePath, pageKey, projectSlug), site);
  if (locale !== defaultLocale) {
    url.searchParams.set('lang', locale);
  }
  return url.href;
}

export function shareImagePath(
  username: string,
  projectSlug: string | null,
): string {
  const project = projectSlug === null ? '' : `/projects/${projectSlug}`;
  return `/assets/portfolios/${username}${project}/share.jpg`;
}

export function exampleAddresses(
  username: string,
  template: string,
): SiteAddresses {
  return {
    ...publicAddresses(username),
    basePath: `/${EXAMPLE_ROUTE}/${template}`,
  };
}

export function publicAddresses(username: string): SiteAddresses {
  return {
    basePath: `/${username}`,
    avatarPath: `/assets/portfolios/${username}/avatar`,
    projectImagePath: (publicId) => `/assets/projects/${publicId}/image`,
    playerId: (publicId) => publicId,
  };
}

export function previewAddresses(
  token: string,
  playerIds: ReadonlyMap<string, string>,
): SiteAddresses {
  const basePath = `/${PREVIEW_ROUTE}/${token}`;
  return {
    basePath,
    avatarPath: `${basePath}/assets/avatar`,
    projectImagePath: (publicId) =>
      `${basePath}/assets/projects/${publicId}/image`,
    playerId: (publicId) => playerIds.get(publicId)!,
  };
}
