import type {
  ProjectContext,
  SiteContext,
} from '../interfaces/site-context.interface.js';
import { toPlayPageContext } from './play-page.mapper.js';

const SITE = 'http://site.localhost';
const TOKEN = 't'.repeat(43);
const PROJECT = {
  slug: 'game',
  name: 'Game',
  play_url: '/ada/projects/game/play',
} as ProjectContext;

function toContext(locale: 'fr' | 'en', overrides: Partial<SiteContext> = {}) {
  const query = locale === 'fr' ? '' : '?lang=en';
  return {
    username: 'ada',
    locale,
    t: { player_reload: 'Reload' },
    nav: [
      { key: 'home', url: `/ada${query}` },
      { key: 'projects', url: `/ada/projects${query}` },
    ],
    page: { canonical_url: `${SITE}/ada/projects/game${query}` },
    profile: { name: 'Ada' },
    report: { url: 'http://app.localhost/report', label: 'Report it' },
    ...overrides,
  } as unknown as SiteContext;
}

describe('toPlayPageContext', () => {
  it.each([
    ['fr', 'Portfolio de Ada', 'Signaler', `${SITE}/ada/projects/game/play`],
    [
      'en',
      'Ada’s portfolio',
      'Report',
      `${SITE}/ada/projects/game/play?lang=en`,
    ],
  ] as const)(
    'builds the banner and the share address in %s',
    (locale, portfolio, report, share) => {
      const context = toContext(locale);
      const page = toPlayPageContext(context, PROJECT);
      expect(page).toMatchObject({
        locale,
        share_url: share,
        t: context.t,
        project: PROJECT,
        portfolio: { label: portfolio, url: context.nav[0].url },
        report: {
          url: 'http://app.localhost/report',
          label: report,
          name: 'Report it',
        },
      });
      expect(page.page).toBe(context.page);
      expect(page.script_required).toContain('JavaScript');
    },
  );

  it('shares the public address from a preview, without its token', () => {
    const page = toPlayPageContext(
      toContext('fr', {
        nav: [
          {
            key: 'home',
            url: `/_preview/${TOKEN}`,
            label: 'Home',
            current: false,
          },
        ],
        report: null,
      }),
      { ...PROJECT, play_url: `/_preview/${TOKEN}/projects/game/play` },
    );
    expect(page.share_url).toBe(`${SITE}/ada/projects/game/play`);
    expect(page.portfolio.url).toBe(`/_preview/${TOKEN}`);
    expect(page.report).toBeNull();
  });
});
