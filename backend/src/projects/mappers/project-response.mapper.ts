import { keyVersion } from '../../storage/key-version.js';
import type { ProjectResponseDto } from '../dto/project-response.dto.js';
import type { Project } from '../entities/project.entity.js';

export function toProjectResponse(
  {
    publicId,
    slug,
    name,
    description,
    type,
    source,
    stack,
    contributors,
    repoUrl,
    demoUrl,
    bundleKey,
    imageKey,
    published,
    featured,
    createdAt,
    updatedAt,
  }: Project,
  username: string,
  site: URL,
): ProjectResponseDto {
  return {
    publicId,
    slug,
    name,
    description,
    type,
    source,
    stack,
    contributors,
    repoUrl,
    demoUrl,
    url: new URL(`${username}/projects/${slug}`, site).href,
    playable: bundleKey !== null,
    imageVersion: imageKey === null ? null : keyVersion(imageKey),
    published,
    featured,
    createdAt,
    updatedAt,
  };
}
