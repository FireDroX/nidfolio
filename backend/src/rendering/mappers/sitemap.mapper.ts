import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import type { PortfolioConfig } from '../theme/theme.interface.js';
import { publicPageUrl } from './site-addresses.js';
import { SiteContextMapper } from './site-context.mapper.js';
import { listLocales } from './site-locale.js';

const DECLARATION = '<?xml version="1.0" encoding="UTF-8"?>';
const NAMESPACE = 'http://www.sitemaps.org/schemas/sitemap/0.9';
const XHTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';

const XML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};

export interface SitemapPortfolio {
  site: URL;
  portfolio: Pick<Portfolio, 'username' | 'headline' | 'defaultLocale'>;
  config: PortfolioConfig;
  projectSlugs: string[];
}

export function escapeXml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => XML_ENTITIES[character]);
}

export function toSitemapEntries({
  site,
  portfolio,
  config,
  projectSlugs,
}: SitemapPortfolio): string[] {
  const { username, defaultLocale } = portfolio;
  const visible = SiteContextMapper.listVisiblePages(config);
  const pages = [
    ...visible.map((pageKey) => ({ pageKey, projectSlug: null })),
    ...(visible.includes('projects') ? projectSlugs : []).map(
      (projectSlug) => ({ pageKey: 'project' as const, projectSlug }),
    ),
  ];
  const locales = listLocales(portfolio);
  return pages.flatMap((page) => {
    const versions = locales.map((locale) => ({
      locale,
      address: escapeXml(
        publicPageUrl({ ...page, site, username, locale, defaultLocale }),
      ),
    }));
    const alternates =
      versions.length > 1
        ? versions
            .map(
              ({ locale, address }) =>
                `<xhtml:link rel="alternate" hreflang="${locale}" href="${address}"/>`,
            )
            .join('')
        : '';
    return versions.map(
      ({ address }) => `<url><loc>${address}</loc>${alternates}</url>`,
    );
  });
}

export function toUrlset(entries: string[]): string {
  return [
    DECLARATION,
    `<urlset xmlns="${NAMESPACE}" xmlns:xhtml="${XHTML_NAMESPACE}">`,
    ...entries,
    '</urlset>',
  ].join('\n');
}

export function toSitemapIndex(addresses: string[]): string {
  return [
    DECLARATION,
    `<sitemapindex xmlns="${NAMESPACE}">`,
    ...addresses.map(
      (address) => `<sitemap><loc>${escapeXml(address)}</loc></sitemap>`,
    ),
    '</sitemapindex>',
  ].join('\n');
}
