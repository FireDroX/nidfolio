export const SLUG_LENGTH = 60;

const TRANSLITERATIONS: Record<string, string> = {
  œ: 'oe',
  æ: 'ae',
  ß: 'ss',
  ø: 'o',
  đ: 'd',
  ł: 'l',
};
const ID_PART_LENGTH = 8;

export function toProjectSlug(name: string, publicId: string): string {
  const slug = name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/[œæßøđł]/g, (letter) => TRANSLITERATIONS[letter])
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, SLUG_LENGTH)
    .replace(/-$/, '');
  return slug || `project-${publicId.slice(0, ID_PART_LENGTH)}`;
}

export function toDistinctSlug(slug: string, publicId: string): string {
  const suffix = publicId.slice(0, ID_PART_LENGTH);
  const base = slug.slice(0, SLUG_LENGTH - suffix.length - 1);
  return `${base.replace(/-$/, '')}-${suffix}`;
}
