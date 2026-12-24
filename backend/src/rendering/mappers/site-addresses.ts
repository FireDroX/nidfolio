import { PREVIEW_ROUTE } from '../../common/variables.global.js';

export interface SiteAddresses {
  basePath: string;
  avatarPath: string;
  projectImagePath: (publicId: string) => string;
  playerId: (publicId: string) => string;
}

export function shareImagePath(
  username: string,
  projectSlug: string | null,
): string {
  const project = projectSlug === null ? '' : `/projects/${projectSlug}`;
  return `/assets/portfolios/${username}${project}/share.jpg`;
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
