import { toAsciiSlug } from '../common/ascii-slug.js';

export const SLUG_LENGTH = 60;

const ID_PART_LENGTH = 8;

export function toProjectSlug(name: string, publicId: string): string {
  const slug = toAsciiSlug(name, SLUG_LENGTH);
  return slug || `project-${publicId.slice(0, ID_PART_LENGTH)}`;
}

export function toDistinctSlug(slug: string, publicId: string): string {
  const suffix = publicId.slice(0, ID_PART_LENGTH);
  const base = slug.slice(0, SLUG_LENGTH - suffix.length - 1);
  return `${base.replace(/-$/, '')}-${suffix}`;
}
