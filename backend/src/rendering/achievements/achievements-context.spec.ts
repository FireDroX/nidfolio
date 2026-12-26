import { createRequire } from 'node:module';
import { TEMPLATES_ROOT } from '../../common/paths.js';
import type { Origins } from '../../origins/origins.interface.js';
import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import type { Project } from '../../projects/entities/project.entity.js';
import { LiquidRendererService } from '../services/liquid-renderer.service.js';
import { SiteAssetsService } from '../services/site-assets.service.js';
import {
  type AchievementsContext,
  type AchievementsSource,
  toAchievementsContext,
  toAchievementsPageContext,
} from './achievements-context.js';

interface JsdomModule {
  JSDOM: new (html: string) => {
    window: {
      document: {
        querySelector: (selector: string) => { content: string } | null;
      };
    };
  };
}

const { JSDOM } = createRequire(import.meta.url)('jsdom') as JsdomModule;

const ORIGINS = { appName: 'Example', isProduction: false } as Origins;

const SOURCE: AchievementsSource = {
  portfolio: {
    username: 'firedrox',
    displayName: 'Adrien Pourlier',
  } as Portfolio,
  config: { version: 1, achievements: true },
  mode: 'auto',
  projects: ['one', 'two', 'three'].map((slug) => ({ slug }) as Project),
  locale: 'en',
  page: 'home',
  projectSlug: null,
};

function renderError(achievements: AchievementsContext | null) {
  const renderer = new LiquidRendererService(
    ORIGINS,
    TEMPLATES_ROOT,
    new SiteAssetsService(ORIGINS, TEMPLATES_ROOT),
  );
  return renderer.renderError(
    {
      status: 404,
      locale: 'en',
      title: 't',
      text: 't',
      links: [],
      app_name: 'Example',
    },
    achievements,
  );
}

describe('achievements data of a page', () => {
  it.each([{ version: 1 }, { version: 1, achievements: false }] as const)(
    'is absent with the settings %j',
    (config) => {
      expect(toAchievementsContext({ ...SOURCE, config })).toBeNull();
    },
  );

  it('describes the page in its language', () => {
    const data = toAchievementsContext(SOURCE);
    expect(data).toMatchObject({
      portfolio: 'firedrox',
      page: 'home',
      project: null,
      pages: ['home', 'about', 'projects', 'contact'],
      projects: ['one', 'two', 'three'],
      first_name: 'adrien',
      notification_label: 'Easter egg found!',
      locked_label: 'Locked',
    });
    expect(data?.items).toHaveLength(16);
    expect(data?.items[0]).toEqual({
      key: 'hidden-page',
      emoji: '🕵️‍♂️',
      name: 'Hidden Page',
      description: 'You found a hidden page!',
    });
    expect(
      toAchievementsContext({ ...SOURCE, locale: 'fr' })?.items[0].name,
    ).toBe('Page cachée');
  });

  it('gives the page hints in its language, without Cheater', () => {
    const data = toAchievementsContext({
      ...SOURCE,
      mode: 'dark',
      locale: 'fr',
    })!;

    const page = toAchievementsPageContext(data, 'fr');

    expect(page.total).toBe(page.items.length);
    expect(page.items.map(({ key }) => key)).toEqual(
      data.items.map(({ key }) => key).filter((key) => key !== 'cheater'),
    );
    expect(page.items.map(({ key }) => key)).not.toContain('burning-eyes');
    expect(page.items.map(({ key }) => key)).not.toContain('the-curator');
    expect(page.items.find(({ key }) => key === 'konami-code')).toEqual({
      key: 'konami-code',
      emoji: '🎮',
      name: 'Code Konami',
      hint: 'Le premier code de triche de l’histoire.',
    });
  });

  it('counts no project when their page is hidden', () => {
    const data = toAchievementsContext({
      ...SOURCE,
      config: { version: 1, achievements: true, pages: { projects: false } },
    });
    expect(data?.projects).toEqual([]);
    expect(data?.items.map(({ key }) => key)).not.toContain('project-hopper');
  });

  it('survives hostile characters inside the attribute', async () => {
    const data = toAchievementsContext(SOURCE)!;
    const hostile = `"'><script>alert(1)</script>&amp;`;
    data.items[0].name = hostile;

    const html = await renderError(data);

    expect(html).not.toContain('<script>');
    const meta = new JSDOM(html).window.document.querySelector(
      'meta[name="pl-achievements"]',
    );
    expect(JSON.parse(meta!.content)).toEqual(data);
    expect(html).toContain(
      '<script type="module" src="/assets/platform/achievements.js?v=',
    );
  });

  it('adds nothing to a page without achievements', async () => {
    const html = await renderError(null);
    expect(html).not.toContain('achievements');
    expect(html).toMatch(/error\.css\?v=\w+">\n<\/head>/);
  });
});
