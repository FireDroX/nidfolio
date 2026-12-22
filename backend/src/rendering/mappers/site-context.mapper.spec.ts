import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import type { PortfolioConfig } from '../theme/theme.interface.js';
import { SiteContextMapper } from './site-context.mapper.js';

const PORTFOLIO = {
  username: 'firedrox',
  displayName: 'Adrien',
  headline: { fr: 'Développeur', en: 'Developer' },
  bio: { fr: 'Bio' },
  defaultLocale: 'fr',
  lookingFor: null,
  avatarKey: null,
} as unknown as Portfolio;

const ON: PortfolioConfig = { version: 1, achievements: true };

function toContext(config: PortfolioConfig, requestedLocale: string | null) {
  return SiteContextMapper.toContext({
    portfolio: PORTFOLIO,
    content: { links: [], pathSteps: [], skills: [] },
    projects: [],
    config,
    pageKey: 'achievements',
    projectSlug: null,
    requestedLocale,
    templateOverride: null,
    origins: {
      appName: 'Example',
      site: new URL('http://site.localhost'),
    } as never,
    today: '2026-12-22',
  });
}

describe('achievements page', () => {
  it.each([{ version: 1 }, { version: 1, achievements: false }] as const)(
    'does not exist with the settings %j',
    (config) => {
      expect(toContext(config, null)).toBeNull();
    },
  );

  it('is visible only when turned on, and never part of the pages', () => {
    expect(SiteContextMapper.isVisible('achievements', ON)).toBe(true);
    expect(SiteContextMapper.listVisiblePages(ON)).toEqual([
      'home',
      'about',
      'projects',
      'contact',
    ]);
  });

  it('keeps the requested language and stays out of the menu', () => {
    const context = toContext(ON, 'en')!;
    expect(context.page).toMatchObject({
      key: 'achievements',
      title: 'Achievements · Adrien',
      description: context.t.achievements_text,
      canonical_url: 'http://site.localhost/firedrox/achievements?lang=en',
    });
    expect(context.locales.map(({ url }) => url)).toEqual([
      '/firedrox/achievements',
      '/firedrox/achievements?lang=en',
    ]);
    expect(context.nav.map(({ url }) => url)).not.toContain(
      '/firedrox/achievements?lang=en',
    );
    expect(context.nav.some(({ current }) => current)).toBe(false);
  });
});
