import { createHash } from 'node:crypto';
import { SHARE_LAYOUT_VERSION } from '../../images/images.constants.js';
import type {
  PictureShape,
  ShareCard,
  SharePicture,
} from '../../images/share-card.interface.js';
import type { Origins } from '../../origins/origins.interface.js';
import type { Locale } from '../../portfolios/entities/localized-text.js';
import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import type { Project } from '../../projects/entities/project.entity.js';
import type { Theme } from '../theme/theme.interface.js';
import { LANDING_MESSAGES } from '../messages/messages.js';
import { localize } from './site-locale.js';

export interface ShareCardSource {
  portfolio: Portfolio;
  project: Project | null;
  theme: Theme;
  locale: Locale;
  origins: Origins;
}

function toPicture(
  key: string | null,
  shape: PictureShape,
): SharePicture | null {
  return key === null ? null : { key, shape };
}

export function toShareCard({
  portfolio,
  project,
  theme,
  locale,
  origins,
}: ShareCardSource): ShareCard {
  const { username, displayName, defaultLocale } = portfolio;
  const shared = {
    address: `${origins.site.host}/${username}`,
    colors: theme.colors[theme.mode === 'auto' ? 'dark' : theme.mode],
    fonts: theme.fonts,
  };
  return project === null
    ? {
        ...shared,
        title: displayName,
        fallbackTitle: username,
        subtitle: localize(portfolio.headline, locale, defaultLocale),
        author: null,
        picture: toPicture(portfolio.avatarKey, 'circle'),
      }
    : {
        ...shared,
        title: project.name,
        fallbackTitle: project.slug,
        subtitle: localize(project.description, locale, defaultLocale),
        author: displayName,
        picture: toPicture(project.imageKey, 'thumbnail'),
      };
}

const PRODUCT_COLORS = {
  bg: '#0e0e0e',
  surface: '#171616',
  ink: '#e7e5e5',
  muted: '#acabaa',
  accent: '#e7e5e5',
};

export function toProductShareCard(
  { appName, site }: Origins,
  locale: Locale,
): ShareCard {
  return {
    title: appName,
    fallbackTitle: appName,
    subtitle: LANDING_MESSAGES[locale].heading,
    author: null,
    address: site.host,
    colors: PRODUCT_COLORS,
    fonts: { display: 'urbanist', text: 'urbanist' },
    picture: null,
  };
}

export function shareCardVersion(card: ShareCard): string {
  return createHash('sha256')
    .update(`${SHARE_LAYOUT_VERSION}${JSON.stringify(card)}`)
    .digest('hex')
    .slice(0, 16);
}
