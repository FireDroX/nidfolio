import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import type { Project } from '../../projects/entities/project.entity.js';
import type { PortfolioConfig, Theme } from '../theme/theme.interface.js';
import {
  previewAddresses,
  publicAddresses,
  type SiteAddresses,
} from './site-addresses.js';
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

const PALETTE = {
  bg: '#000000',
  surface: '#111111',
  ink: '#eeeeee',
  muted: '#999999',
  accent: '#ff0000',
};
const THEME: Theme = {
  name: 'Theme',
  mode: 'dark',
  colors: { dark: PALETTE, light: PALETTE },
  fonts: { display: 'urbanist', text: 'inter' },
};

function toContext(config: PortfolioConfig, requestedLocale: string | null) {
  return SiteContextMapper.toContext({
    portfolio: PORTFOLIO,
    content: { links: [], pathSteps: [], skills: [] },
    projects: [],
    config,
    theme: THEME,
    pageKey: 'achievements',
    projectSlug: null,
    requestedLocale,
    templateOverride: null,
    addresses: publicAddresses('firedrox'),
    origins: {
      appName: 'Example',
      app: new URL('http://app.localhost'),
      site: new URL('http://site.localhost'),
    } as never,
    today: '2026-12-22',
    isPreview: false,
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

describe('preview addresses', () => {
  const PROJECT = {
    publicId: 'abcdefgh12345678',
    slug: 'game',
    name: 'Game',
    description: { fr: 'Jeu' },
    type: 'game',
    stack: [],
    contributors: [],
    imageKey: 'portfolios/1/image-0a1b2c3d4e5f.webp',
    bundleKey: 'portfolios/1/bundle-0a1b2c3d4e5f',
    createdAt: new Date('2026-01-01T00:00:00Z'),
  } as unknown as Project;
  const TOKEN = 't'.repeat(43);
  const origins = {
    appName: 'Example',
    app: new URL('http://app.localhost'),
    site: new URL('http://site.localhost'),
    projects: new URL('http://projects.localhost'),
  } as never;

  function toProjectPage(
    addresses: SiteAddresses,
    requestedLocale = 'en',
    pageKey: 'project' | 'home' = 'project',
    isPreview = false,
    project = PROJECT,
  ) {
    return SiteContextMapper.toContext({
      portfolio: { ...PORTFOLIO, avatarKey: 'portfolios/1/avatar-0a.png' },
      content: { links: [], pathSteps: [], skills: [] },
      projects: [project],
      config: { version: 1 },
      theme: THEME,
      pageKey,
      projectSlug: pageKey === 'project' ? 'game' : null,
      requestedLocale,
      templateOverride: null,
      addresses,
      origins,
      today: '2026-12-22',
      isPreview,
    })!;
  }

  const published = toProjectPage(publicAddresses('firedrox'));
  const inPreview = previewAddresses(
    TOKEN,
    new Map([[PROJECT.publicId, 'zzzzzzzz00000000']]),
  );
  const preview = toProjectPage(inPreview, 'en', 'project', true);

  it.each([
    ['fr', 'Image du projet Game'],
    ['en', 'Picture of the project Game'],
  ])('describes the picture of a project (%s)', (locale, text) => {
    const context = toProjectPage(publicAddresses('firedrox'), locale);
    expect(context.project!.image_alt).toBe(text);
    expect(context.projects.map(({ image_alt }) => image_alt)).toEqual([text]);
  });

  it('keeps every link, image and player inside the preview', () => {
    const base = `/_preview/${TOKEN}`;
    expect(preview.base_url).toBe(base);
    expect(preview.username).toBe('firedrox');
    expect(preview.product).toEqual(published.product);
    const links = [...preview.nav, ...preview.locales, ...preview.projects];
    for (const { url } of links) {
      expect(url.startsWith(base), url).toBe(true);
    }
    expect(preview.project!.url).toBe(`${base}/projects/game?lang=en`);
    expect(preview.profile.avatar_url).toBe(
      `${base}/assets/avatar?v=avatar-0a`,
    );
    expect(preview.project!.image_url).toBe(
      `${base}/assets/projects/${PROJECT.publicId}/image?v=image-0a1b2c3d4e5f`,
    );
    expect(preview.project!.player_url).toBe(
      'http://zzzzzzzz00000000.projects.localhost/',
    );
  });

  it('keeps the public addresses in the metadata', () => {
    expect(preview.page).toEqual(published.page);
    expect(preview.page.image_url).toBe(published.page.image_url);
    expect(preview.locales.map(({ canonical_url }) => canonical_url)).toEqual(
      published.locales.map(({ canonical_url }) => canonical_url),
    );
    expect(JSON.stringify(preview.page)).not.toContain(TOKEN);
  });

  it.each([
    ['fr', 'home', 'Signaler ce portfolio', ''],
    ['en', 'home', 'Report this portfolio', ''],
    ['fr', 'project', 'Signaler ce projet', '&project=game'],
    ['en', 'project', 'Report this project', '&project=game'],
  ] as const)(
    'links the report page from the %s %s page',
    (locale, pageKey, label, project) => {
      const addresses = publicAddresses('firedrox');
      expect(toProjectPage(addresses, locale, pageKey).report).toEqual({
        url: `http://app.localhost/report?portfolio=firedrox${project}&lang=${locale}`,
        label,
      });
    },
  );

  it.each([
    ['fr', '/firedrox/projects/game/play'],
    ['en', '/firedrox/projects/game/play?lang=en'],
  ])('gives the address of the full page (%s)', (locale, url) => {
    const context = toProjectPage(publicAddresses('firedrox'), locale);
    expect(context.project!.play_url).toBe(url);
  });

  it('keeps the full page inside the preview', () => {
    expect(preview.project!.play_url).toBe(
      `/_preview/${TOKEN}/projects/game/play?lang=en`,
    );
  });

  it('gives no full page to a project without files', () => {
    const context = toProjectPage(
      publicAddresses('firedrox'),
      'fr',
      'project',
      false,
      { ...PROJECT, bundleKey: null },
    );
    expect(context.project).toMatchObject({
      player_url: null,
      play_url: null,
    });
  });

  it('offers no report link in a preview', () => {
    expect(preview.report).toBeNull();
    expect(toProjectPage(inPreview, 'fr', 'home', true).report).toBeNull();
  });

  it('leaves the public addresses as they were', () => {
    expect(published.base_url).toBe('/firedrox');
    expect(published.project!.url).toBe('/firedrox/projects/game?lang=en');
    expect(published.project!.player_url).toBe(
      `http://${PROJECT.publicId}.projects.localhost/`,
    );
  });

  it('announces the share image of each page with its size and a text', () => {
    const toPage = (locale: string, pageKey: 'project' | 'home') =>
      toProjectPage(publicAddresses('firedrox'), locale, pageKey).page;
    const site = 'http://site.localhost/assets/portfolios/firedrox';
    const version = /v=[0-9a-f]{16}$/;

    expect(toPage('fr', 'home')).toMatchObject({
      image_width: 1200,
      image_height: 630,
      image_alt: 'Portfolio de Adrien : Développeur',
    });
    expect(toPage('en', 'home').image_alt).toBe(
      'Portfolio of Adrien: Developer',
    );
    expect(toPage('fr', 'project').image_alt).toBe('Projet Game, par Adrien');
    expect(published.page.image_alt).toBe('Project Game, by Adrien');

    for (const [url, start] of [
      [toPage('fr', 'home').image_url, `${site}/share.jpg?`],
      [toPage('en', 'home').image_url, `${site}/share.jpg?lang=en&`],
      [toPage('fr', 'project').image_url, `${site}/projects/game/share.jpg?`],
      [published.page.image_url, `${site}/projects/game/share.jpg?lang=en&`],
    ]) {
      expect(url.startsWith(start), url).toBe(true);
      expect(url.slice(start.length)).toMatch(version);
    }
  });
});

describe('link to the product', () => {
  it.each([
    [null, 'fr', 'Portfolio créé avec Example'],
    ['en', 'en', 'Portfolio made with Example'],
  ])(
    'takes its name and address from the configuration (%s)',
    (requestedLocale, locale, label) => {
      expect(toContext(ON, requestedLocale)!.product).toEqual({
        name: 'Example',
        url: `http://site.localhost/?lang=${locale}`,
        label,
      });
    },
  );
});
