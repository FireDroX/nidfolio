export const SLUG_LENGTH = 60;

const TRANSLITERATIONS: Record<string, string> = {
  œ: 'oe',
  æ: 'ae',
  ß: 'ss',
  ø: 'o',
  đ: 'd',
  ł: 'l',
};
const FALLBACK_ID_LENGTH = 8;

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
  return slug || `project-${publicId.slice(0, FALLBACK_ID_LENGTH)}`;
}
