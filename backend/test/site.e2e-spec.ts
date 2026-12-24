import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { PortfoliosService } from '../src/portfolios/services/portfolios.service.js';
import { Project } from '../src/projects/entities/project.entity.js';
import { createTestApp, FIXTURE_TEMPLATES } from './support/create-test-app.js';
import { queryFailure } from './support/query-failure.js';
import { type DemoContent, openDemoContent } from './support/seed-demos.js';

const HOSTILE = `<script>alert(1)</script>"'><img src=x onerror=alert(1)>{{ 7 | times: 7 }}`;

const ACHIEVEMENTS_SCRIPT =
  /<script type="module" src="\/assets\/platform\/achievements\.js\?v=\w+"><\/script>/;
const ENTITIES: Record<string, string> = {
  '&#34;': '"',
  '&#39;': "'",
  '&lt;': '<',
  '&gt;': '>',
  '&amp;': '&',
};

function readAchievements(html: string): unknown {
  const content = /<meta name="pl-achievements" content="([^"]*)">/.exec(
    html,
  )?.[1];
  return content === undefined
    ? null
    : JSON.parse(
        content.replace(/&(#34|#39|lt|gt|amp);/g, (entity) => ENTITIES[entity]),
      );
}

describe('portfolio pages', () => {
  let app: NestExpressApplication;
  let content: DemoContent;

  function visit(url: string, target = app) {
    return request(target.getHttpServer())
      .get(url)
      .set('Host', 'localhost:3000');
  }

  async function changeDemo(
    changes: Omit<Partial<Portfolio>, 'config' | 'template'> & {
      config?: object;
    },
  ): Promise<void> {
    await content.database.manager.update(
      Portfolio,
      { username: 'demo' },
      changes,
    );
  }

  async function findProject(slug: string): Promise<Project> {
    return content.database.manager.findOneByOrFail(Project, { slug });
  }

  beforeAll(async () => {
    content = await openDemoContent();
    app = await createTestApp({
      templatesRoot: FIXTURE_TEMPLATES,
      origins: {},
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    return content.seedAll();
  });

  afterAll(async () => {
    await app.close();
    await content.close();
  });

  it.each([
    ['/firedrox', 'Développeur web, je cherche une alternance'],
    ['/firedrox/about', 'Bachelor Informatique'],
    ['/firedrox/projects', '4 projets'],
    ['/firedrox/projects/orbite', 'changez d’orbite'],
    ['/firedrox/contact', 'contact@addrien.fr'],
    ['/demo', 'Stage dès avril 2027 · 3 mois'],
  ])('renders %s', async (url, text) => {
    const response = await visit(url);
    expect(response.status).toBe(200);
    expect(response.type).toBe('text/html');
    expect(response.text).toContain(text);
  });

  it('uses the language of the URL only when the portfolio has it', async () => {
    const english = await visit('/firedrox?lang=en');
    expect(english.text).toContain('Web developer looking for');
    expect(english.text).toContain('href="/firedrox/about?lang=en"');
    expect(english.headers['content-language']).toBe('en');

    const french = await visit('/demo?lang=en');
    expect(french.text).toContain('Étudiante en BUT Informatique');
    expect(french.text).toContain('href="/demo/about"');
    expect((await visit('/firedrox?lang=de')).text).toContain('Développeur');
  });

  it('falls back to the default language for a missing text', async () => {
    await content.database.manager.update(
      Project,
      { slug: 'orbite' },
      { description: { fr: 'Seulement en français' } },
    );
    const { text } = await visit('/firedrox/projects/orbite?lang=en');
    expect(text).toContain('Seulement en français');
  });

  it.each([
    '/nobody',
    '/admin',
    '/Firedrox',
    '/firedrox/unknown',
    '/firedrox/projects/unknown',
    '/firedrox/projects/orbite/extra',
    '/api/health',
    '/_site/firedrox',
  ])('answers 404 to %s', async (url) => {
    const response = await visit(url);
    expect(response.status).toBe(404);
    expect(response.text).toContain('Page introuvable');
  });

  function linksOf(html: string): [string, string][] {
    return [
      ...html.matchAll(/<a class="link" href="([^"]*)">([^<]*)<\/a>/g),
    ].map(([, url, label]) => [url, label]);
  }

  const HOME: [string, string] = ['/?lang=fr', 'Retour à l’accueil'];

  it.each([
    '/nobody',
    '/admin',
    '/Firedrox',
    '/nobody/projects/unknown',
    '/api/health',
  ])('only offers the home page on the 404 of %s', async (url) => {
    const { text } = await visit(url);
    expect(linksOf(text)).toEqual([HOME]);
    expect(text).not.toContain(url);
  });

  it.each([
    '/demo/unknown',
    '/demo/projects/unknown',
    '/demo/projects/paires/extra',
  ])('offers the portfolio first on the 404 of %s', async (url) => {
    const { text } = await visit(url);
    expect(linksOf(text)).toEqual([
      ['/demo?lang=fr', 'Voir ce portfolio'],
      HOME,
    ]);
    expect(text).not.toContain(url);
  });

  it.each([
    ['/demo/unknown?lang=en', 'fr'],
    ['/demo/unknown', 'en'],
  ])('keeps the language of %s asked with %s', async (url, language) => {
    const { headers, text } = await visit(url).set('Accept-Language', language);
    expect(headers['content-language']).toBe('en');
    expect(text).toContain('<html lang="en">');
    expect(text).toContain('Page not found');
    expect(linksOf(text)).toEqual([
      ['/demo?lang=en', 'See this portfolio'],
      ['/?lang=en', 'Back to the home page'],
    ]);
  });

  it('answers the same 404 for every address without a portfolio', async () => {
    const bodies = await Promise.all(
      ['/nobody', '/admin', '/-x', '/nobody/unknown', '/demo-2/about'].map(
        async (url) => (await visit(url)).text,
      ),
    );
    expect(new Set(bodies).size).toBe(1);
  });

  it('offers no link on a failure', async () => {
    await changeDemo({ config: { version: 1, colors: { dark: '</style>' } } });
    const response = await visit('/demo');
    expect(response.status).toBe(500);
    expect(linksOf(response.text)).toEqual([]);
    expect(response.text).not.toContain('<nav>');
  });

  function failNextLookup() {
    vi.spyOn(app.get(PortfoliosService), 'getPublished').mockRejectedValueOnce(
      queryFailure(),
    );
    return vi.spyOn(Logger.prototype, 'error').mockReturnValue();
  }

  it('logs only the reason when the query of a page fails', async () => {
    const log = failNextLookup();
    const { status, type, headers, text } = await visit('/demo');
    expect(status).toBe(500);
    expect(type).toBe('text/html');
    expect(headers['cache-control']).toBe('no-store');
    expect(headers['content-language']).toBe('fr');
    expect(headers['content-security-policy']).toBe(
      (await visit('/nobody')).headers['content-security-policy'],
    );
    expect(text).toContain('La page n’a pas pu s’afficher');
    expect(linksOf(text)).toEqual([]);
    expect(log.mock.calls).toEqual([
      ['A page could not be served: ER_NO_SUCH_TABLE'],
    ]);
  });

  it('logs only the reason when the query of a 404 page fails', async () => {
    const log = failNextLookup();
    const { status, type, headers, text } = await visit('/demo/unknown');
    expect(status).toBe(404);
    expect(type).toBe('text/html');
    expect(headers['cache-control']).toBe('no-store');
    expect(headers['content-language']).toBe('fr');
    expect(headers['content-security-policy']).toBe(
      (await visit('/nobody')).headers['content-security-policy'],
    );
    expect(text).toContain('Page introuvable');
    expect(linksOf(text)).toEqual([HOME]);
    expect(log.mock.calls).toEqual([
      ['The portfolio of a missing page could not be loaded: ER_NO_SUCH_TABLE'],
    ]);
  });

  it.each(['draft', 'suspended'] as const)(
    'answers 404 when the portfolio is %s',
    async (status) => {
      await changeDemo({ status });
      expect((await visit('/demo')).status).toBe(404);
      expect((await visit('/assets/portfolios/demo/avatar')).status).toBe(404);
      const { publicId } = await findProject('paires');
      expect((await visit(`/assets/projects/${publicId}/image`)).status).toBe(
        404,
      );
    },
  );

  it.each([
    ['about', ['/demo/about']],
    ['projects', ['/demo/projects', '/demo/projects/paires']],
    ['contact', ['/demo/contact']],
  ])('hides the page %s and its links', async (page, urls) => {
    await changeDemo({ config: { version: 1, pages: { [page]: false } } });
    for (const url of urls) {
      expect((await visit(url)).status).toBe(404);
    }
    const home = await visit('/demo');
    expect(home.status).toBe(200);
    expect(home.text).not.toContain(urls[0]);
  });

  it('hides an unpublished project', async () => {
    const { id, publicId } = await findProject('paires');
    await content.database.manager.update(Project, id, { published: false });
    expect((await visit('/demo/projects/paires')).status).toBe(404);
    expect((await visit('/demo/projects')).text).not.toContain('Paires');
    expect((await visit(`/assets/projects/${publicId}/image`)).status).toBe(
      404,
    );
  });

  it('applies the colours of the portfolio settings', async () => {
    await changeDemo({
      config: {
        version: 1,
        mode: 'dark',
        colors: { dark: { accent: '#12ab34' } },
      },
    });
    const { text } = await visit('/demo');
    expect(text).toContain(':root{color-scheme:dark;--bg:#0e0e0e');
    expect(text).toContain('--accent:#12ab34');
  });

  it('refuses to render invalid settings', async () => {
    await changeDemo({ config: { version: 1, colors: { dark: '</style>' } } });
    const response = await visit('/demo');
    expect(response.status).toBe(500);
    expect(response.text).not.toContain('Invalid portfolio settings');
  });

  it('changes template with the URL, except in production', async () => {
    const switched = await visit('/firedrox?template=minimal');
    expect(switched.text).toContain('data-template="minimal"');
    expect(switched.text).toContain('/firedrox/about?template=minimal');
    for (const template of ['unknown', '../signature', '']) {
      const { text } = await visit(`/firedrox?template=${template}`);
      expect(text).toContain('data-template="signature"');
    }

    const production = await createTestApp({
      templatesRoot: FIXTURE_TEMPLATES,
      origins: { isProduction: true },
    });
    const { text } = await visit('/firedrox?template=minimal', production);
    expect(text).toContain('data-template="signature"');
    expect(text).toContain('href="/firedrox/about"');
    await production.close();
  });

  it('displays hostile content as text on every page', async () => {
    await changeDemo({
      displayName: HOSTILE.slice(0, 80),
      headline: { fr: HOSTILE },
      bio: { fr: HOSTILE },
      about: { fr: HOSTILE },
      location: HOSTILE.slice(0, 80),
      contactEmail: HOSTILE,
    });
    const project = await findProject('paires');
    await content.database.manager.update(Project, project.id, {
      name: HOSTILE,
      description: { fr: HOSTILE },
      stack: [HOSTILE],
      contributors: [HOSTILE],
    });
    for (const page of [
      '',
      '/about',
      '/projects',
      '/projects/paires',
      '/contact',
    ]) {
      const { status, text } = await visit(`/demo${page}`);
      expect(status).toBe(200);
      expect(text).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
      expect(text).not.toContain('<script>');
      expect(text).not.toContain('<img src=x');
    }
  });

  it('sends a strict policy with a nonce for the variables only', async () => {
    const { headers, text } = await visit('/firedrox/projects/orbite');
    const policy = headers['content-security-policy'];
    const nonce = /'nonce-([^']+)'/.exec(policy)?.[1];
    const { publicId } = await findProject('orbite');
    const origin = `http://${publicId}.projects.localhost:3000`;
    expect(policy).toContain("default-src 'none'; script-src 'self';");
    expect(policy).toContain(`frame-src ${origin};`);
    expect(policy).toContain('frame-ancestors http://app.localhost:5173');
    expect(text.split(`nonce="${nonce}"`)).toHaveLength(2);
    expect(text).toContain(`<iframe data-src="${origin}/"`);
    expect(text).toContain(`data-pl-save="${publicId}"`);
    expect(text).toContain(
      'sandbox="allow-scripts allow-forms allow-modals allow-pointer-lock"',
    );
    expect(headers['set-cookie']).toBeUndefined();

    const second = await visit('/firedrox/projects/nestwiki');
    expect(second.headers['content-security-policy']).toContain(
      "frame-src 'none'",
    );
    expect(second.headers['content-security-policy']).not.toContain(nonce);
    expect(second.text).not.toContain('<iframe');
  });

  it('only links the contributors known to be on GitHub', async () => {
    const { text } = await visit('/firedrox/projects/orbite');
    expect(text).toContain(
      '<b data-url="https://github.com/FireDroX">FireDroX</b>',
    );
    expect(text).toContain('<b data-url="">Claude</b>');
  });

  it('serves images without exposing their storage key', async () => {
    const { publicId, imageKey } = await findProject('paires');
    const image = await visit(`/assets/projects/${publicId}/image`);
    expect(image.status).toBe(200);
    expect(image.type).toBe('image/webp');
    expect(image.headers['x-content-type-options']).toBe('nosniff');
    expect((await visit('/demo/projects/paires')).text).not.toContain(imageKey);

    const cached = await visit(`/assets/projects/${publicId}/image`).set(
      'If-None-Match',
      image.headers.etag,
    );
    expect(cached.status).toBe(304);
    expect((await visit('/assets/portfolios/demo/avatar')).status).toBe(200);
    expect((await visit('/assets/portfolios/firedrox/avatar')).status).toBe(
      404,
    );
  });

  it.each([
    ['/assets/platform/terminal.js', 200],
    ['/assets/platform/achievements.js', 200],
    ['/assets/platform/achievement-toasts.js', 200],
    ['/assets/platform/achievements-page.js', 200],
    ['/assets/platform/achievements.css', 200],
    ['/assets/platform/fonts/inter-latin-wght-normal.woff2', 200],
    ['/assets/templates/signature/style.css', 200],
    ['/assets/templates/signature/assets/file.txt', 200],
    ['/assets/templates/signature/theme.json', 404],
    ['/assets/templates/signature/home.liquid', 404],
    ['/assets/templates/signature/assets/.hidden', 404],
    ['/assets/templates/signature/assets/..%2Fhome.liquid', 404],
    ['/assets/templates/..%2Fsignature/style.css', 404],
    ['/assets/platform/..%2F..%2Fpackage.json', 404],
    ['/assets/platform/%00', 404],
    ['/assets/platform/fonts', 404],
  ])('answers %s with %i', async (url, status) => {
    expect((await visit(url)).status).toBe(status);
  });

  describe('achievements', () => {
    const on = { version: 1, achievements: true };

    it('gives their data and script to a portfolio that turned them on', async () => {
      const home = await visit('/firedrox');
      expect(home.text).toMatch(ACHIEVEMENTS_SCRIPT);
      expect(readAchievements(home.text)).toMatchObject({
        portfolio: 'firedrox',
        page: 'home',
        project: null,
        pages: ['home', 'about', 'projects', 'contact'],
        projects: ['nestwiki', 'orbite', 'pokeflip-v2', 'homelab'],
        first_name: 'adrien',
      });
      expect(home.headers['content-security-policy']).toContain(
        "script-src 'self';",
      );
      const project = await visit('/firedrox/projects/orbite?lang=en');
      expect(readAchievements(project.text)).toMatchObject({
        page: 'project',
        project: 'orbite',
        items: expect.arrayContaining([
          expect.objectContaining({ key: 'explorer', name: 'Explorer' }),
        ]) as unknown,
      });
    });

    it('have a page of their own, in noindex and out of every menu', async () => {
      const page = await visit('/firedrox/achievements');
      expect(page.status).toBe(200);
      expect(page.text).toContain('<meta name="robots" content="noindex">');
      expect(page.text).toContain('class="pl-achievements-page"');
      expect(page.text).toContain('<nav><a href="/firedrox"');
      expect(page.text).toMatch(ACHIEVEMENTS_SCRIPT);
      expect(readAchievements(page.text)).toMatchObject({
        page: 'achievements',
      });
      for (const url of [
        '/firedrox',
        '/firedrox/about',
        '/firedrox/projects',
        '/firedrox/projects/orbite',
        '/firedrox/contact',
      ]) {
        const { text } = await visit(url);
        expect(text, url).not.toContain('href="/firedrox/achievements');
        expect(text, url).not.toContain('noindex');
      }
    });

    it('keep the requested language on their page', async () => {
      const { headers, text } = await visit('/firedrox/achievements?lang=en');
      expect(headers['content-language']).toBe('en');
      expect(text).toContain('Find them all');
      expect(text).toContain('Hint: The first cheat code in history.');
      expect(text).toContain('href="/firedrox/about?lang=en"');
      expect(text).toContain(
        'hreflang="fr" href="http://localhost:3000/firedrox/achievements"',
      );
      expect(text).toContain(
        'hreflang="en" href="http://localhost:3000/firedrox/achievements?lang=en"',
      );
    });

    it('show hints on the locked cards, never a description', async () => {
      const { text } = await visit('/firedrox/achievements');
      const { items } = readAchievements(text) as {
        items: { key: string; description: string }[];
      };
      const body = text.slice(text.indexOf('<body>'));
      for (const { key, description } of items) {
        expect(body, key).not.toContain(description);
        expect(
          body.includes(`data-pl-achievement="${key}"`),
          `card of ${key}`,
        ).toBe(key !== 'cheater');
      }
    });

    it('loads nothing when they are off', async () => {
      for (const url of [
        '/demo',
        '/demo/projects/paires',
        '/demo/unknown',
        '/demo/achievements',
      ]) {
        const { text } = await visit(url);
        expect(text, url).not.toContain('achievements');
      }
      await changeDemo({ config: { version: 1, achievements: false } });
      expect((await visit('/demo')).text).not.toContain('achievements');
      const lost = await visit('/demo/unknown');
      expect(linksOf(lost.text)[0]).toEqual([
        '/demo?lang=fr',
        'Voir ce portfolio',
      ]);
      expect(lost.text).not.toContain('achievements');
    });

    it.each([
      '/demo/unknown',
      '/demo/about',
      '/demo/projects/unknown',
      '/demo/projects/paires/extra',
    ])('tells the 404 of %s that it is a lost page', async (url) => {
      await changeDemo({ config: { ...on, pages: { about: false } } });
      const response = await visit(url);
      expect(response.status).toBe(404);
      expect(response.text).toMatch(ACHIEVEMENTS_SCRIPT);
      expect(linksOf(response.text)).toEqual([
        ['/demo?lang=fr', 'Voir ce portfolio'],
        HOME,
      ]);
      expect(readAchievements(response.text)).toMatchObject({
        portfolio: 'demo',
        page: 'not_found',
        project: null,
        pages: ['home', 'projects', 'contact'],
      });
      expect(response.headers['content-security-policy']).toBe(
        (await visit('/nobody')).headers['content-security-policy'],
      );
    });

    it.each(['draft', 'suspended'] as const)(
      'answers the same 404 for a %s portfolio as for an unknown one',
      async (status) => {
        const answer = async (url: string) => {
          const { status: code, headers, text } = await visit(url);
          return { code, headers: { ...headers, date: undefined }, text };
        };
        await changeDemo({ status, config: on });
        for (const path of [
          '',
          '/unknown',
          '/about',
          '/achievements',
          '/projects/unknown',
        ]) {
          for (const query of ['', '?lang=en']) {
            const hidden = await answer(`/demo${path}${query}`);
            expect(hidden.code).toBe(404);
            expect(hidden.text).not.toContain('achievements');
            expect(hidden.text).not.toContain('/demo');
            expect(hidden).toEqual(await answer(`/nobody${path}${query}`));
          }
        }
      },
    );

    it('gives no portfolio data to a missing file', async () => {
      for (const url of [
        '/assets/platform/unknown.js',
        '/assets/portfolios/firedrox/avatar',
        '/assets/templates/signature/theme.json',
      ]) {
        const { status, text } = await visit(url);
        expect(status).toBe(404);
        expect(text, url).not.toContain('achievements');
      }
    });

    it('still answers 404 when the settings cannot be read', async () => {
      await changeDemo({ config: { version: 1, achievements: 'yes' } });
      const response = await visit('/demo/unknown');
      expect(response.status).toBe(404);
      expect(response.text).toContain('Page introuvable');
      expect(response.text).not.toContain('achievements');
      expect(linksOf(response.text)).toEqual([HOME]);
    });
  });
});
