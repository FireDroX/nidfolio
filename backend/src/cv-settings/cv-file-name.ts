import { toAsciiSlug } from '../common/ascii-slug.js';
import type { Portfolio } from '../portfolios/entities/portfolio.entity.js';
import { DISPLAY_NAME_MAX_LENGTH } from '../portfolios/profile.constants.js';

export function toCvFileName({
  displayName,
  username,
}: Pick<Portfolio, 'displayName' | 'username'>): string {
  const name = toAsciiSlug(displayName, DISPLAY_NAME_MAX_LENGTH);
  return `cv-${name || username}.pdf`;
}
