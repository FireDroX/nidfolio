import {
  SHARE_IMAGE_HEIGHT,
  SHARE_IMAGE_WIDTH,
} from '../../images/images.constants.js';
import type { Origins } from '../../origins/origins.interface.js';
import {
  LOCALES,
  type Locale,
} from '../../portfolios/entities/localized-text.js';
import type { ProductPageContext } from '../interfaces/product-page.interface.js';
import { MESSAGES, PRODUCT_MESSAGES } from '../messages/messages.js';
import { LEGAL_PAGES } from '../rendering.constants.js';
import { shareCardVersion, toProductShareCard } from './share-card.mapper.js';

export function toProductPageContext(
  origins: Origins,
  path: string,
  locale: Locale,
  requested: Locale | null,
  page: { title: string; description: string },
): ProductPageContext {
  const { appName, app, site } = origins;
  const card = toProductShareCard(origins, locale);
  const image = new URL('/assets/share.jpg', site);
  image.searchParams.set('lang', locale);
  image.searchParams.set('v', shareCardVersion(card));
  const { skip_to_content, language_label } = MESSAGES[locale];
  const { sign_in, legal_label, legal_pages } = PRODUCT_MESSAGES[locale];
  const inLocale = (page: string, code: Locale) => `${page}?lang=${code}`;
  const url = (address: string) => new URL(address, site).href;
  return {
    locale,
    app_name: appName,
    home_url: inLocale('/', locale),
    sign_in_url: new URL('/login', app).href,
    canonical_url: url(requested ? inLocale(path, requested) : path),
    alternates: [
      ...LOCALES.map((code) => ({
        hreflang: code,
        url: url(inLocale(path, code)),
      })),
      { hreflang: 'x-default', url: url(path) },
    ],
    languages: LOCALES.map((code) => ({
      code,
      url: inLocale(path, code),
      current: code === locale,
    })),
    legal_links: LEGAL_PAGES.map((page) => ({
      label: legal_pages[page],
      url: inLocale(`/${page}`, locale),
      current: path === `/${page}`,
    })),
    share: {
      ...page,
      image_url: image.href,
      image_width: SHARE_IMAGE_WIDTH,
      image_height: SHARE_IMAGE_HEIGHT,
      image_alt: `${appName} : ${card.subtitle}`,
    },
    t: { skip_to_content, language_label, sign_in, legal_label },
  };
}
