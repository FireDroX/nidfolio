import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import sharp from 'sharp';
import request from 'supertest';
import { QueryFailedError } from 'typeorm';
import { Plan } from '../src/plans/entities/plan.entity.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { PortfoliosService } from '../src/portfolios/services/portfolios.service.js';
import { Template } from '../src/templates/entities/template.entity.js';
import { createTestApp } from './support/create-test-app.js';
import { type DemoContent, openDemoContent } from './support/seed-demos.js';

const ORIGINS = {
  appName: 'Atelier',
  app: new URL('http://dashboard.atelier.test:8443'),
  site: new URL('http://pages.atelier.test:8080'),
};

describe('product home page', () => {
  let app: NestExpressApplication;
  let withoutExample: NestExpressApplication;
  let content: DemoContent;

  function visit(url: string, target = app) {
    return request(target.getHttpServer())
      .get(url)
      .set('Host', ORIGINS.site.host);
  }

  function withExample(username: string) {
    return createTestApp({ origins: ORIGINS, examplePortfolio: username });
  }

  function changeExample(
    changes: Omit<Partial<Portfolio>, 'config' | 'template'> & {
      config?: object;
    },
  ): Promise<unknown> {
    return content.database.manager.update(
      Portfolio,
      { username: 'firedrox' },
      changes,
    );
  }

  beforeAll(async () => {
    content = await openDemoContent();
    withoutExample = await withExample('');
    app = await withExample('firedrox');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    return content.seedAll();
  });

  afterAll(async () => {
    await app.close();
    await withoutExample.close();
    await content.close();
  });

  it('is in French by default', async () => {
    const { status, type, headers, text } = await visit('/');
    expect(status).toBe(200);
    expect(type).toBe('text/html');
    expect(headers['content-language']).toBe('fr');
    expect(headers['cache-control']).toBe('no-cache');
    expect(headers.vary).toContain('Accept-Language');
    expect(text).toContain('<html lang="fr">');
    expect(text).toContain(
      '<title>Atelier · Le portfolio des étudiants en informatique</title>',
    );
    expect(text).toContain('Créer mon portfolio');
    expect(text).toContain(
      '<link rel="canonical" href="http://pages.atelier.test:8080/">',
    );
  });

  it.each([
    ['/', 'en-US,en;q=0.9'],
    ['/?lang=en', 'fr'],
  ])('is in English for %s asked with %s', async (url, language) => {
    const { headers, text } = await visit(url).set('Accept-Language', language);
    expect(headers['content-language']).toBe('en');
    expect(text).toContain('<html lang="en">');
    expect(text).toContain('Create my portfolio');
    expect(text).not.toContain('Créer mon portfolio');
  });

  it('keeps an explicit language in its canonical address only', async () => {
    const explicit = await visit('/?lang=en');
    expect(explicit.text).toContain(
      '<link rel="canonical" href="http://pages.atelier.test:8080/?lang=en">',
    );
    const guessed = await visit('/').set('Accept-Language', 'en');
    expect(guessed.text).toContain(
      '<link rel="canonical" href="http://pages.atelier.test:8080/">',
    );
    for (const [hreflang, path] of [
      ['fr', '/?lang=fr'],
      ['en', '/?lang=en'],
      ['x-default', '/'],
    ]) {
      expect(guessed.text).toContain(
        `hreflang="${hreflang}" href="http://pages.atelier.test:8080${path}"`,
      );
    }
  });

  it.each(['/?lang=de', '/?lang=en&lang=en', '/?lang[a]=en'])(
    'ignores the language of %s',
    async (url) => {
      const { status, headers, text } = await visit(url);
      expect(status).toBe(200);
      expect(headers['content-language']).toBe('fr');
      expect(text).not.toMatch(/lang="?de\b/);
    },
  );

  it('takes its name and domains from the configuration', async () => {
    const { text } = await visit('/');
    expect(text).toContain('Atelier');
    expect(text).not.toContain('Nidfolio');
    expect(text).not.toContain('localhost');
    expect(text).toContain(
      'pages.atelier.test:8080/<strong class="who">votre-pseudo<',
    );
    expect(
      text.split('href="http://dashboard.atelier.test:8443/login"'),
    ).toHaveLength(4);
  });

  it('follows the policy of the portfolios, and frames only itself', async () => {
    const { headers, text } = await visit('/');
    const missing = await visit('/nobody');
    expect(headers['content-security-policy']).toBe(
      missing.headers['content-security-policy'].replace(
        "frame-src 'none'",
        "frame-src 'self'",
      ),
    );
    expect(headers['content-security-policy']).toContain(
      "default-src 'none'; script-src 'self'; style-src 'self';",
    );
    expect(headers['content-security-policy']).toContain("frame-src 'self'");
    expect(headers['content-security-policy']).not.toContain('nonce');
    expect(headers['set-cookie']).toBeUndefined();
    expect(text).not.toMatch(/<style|\sstyle=|\son\w+=/i);
    expect(text.match(/<script[^>]*>/gi)).toEqual([
      expect.stringMatching(
        /^<script type="module" src="\/assets\/platform\/landing\.js\?v=\w+">$/,
      ),
    ]);
    expect(text.match(/<iframe/g)).toHaveLength(1);
  });

  it.each([
    '/?lang=fr',
    '/?lang=en',
    '/legal?lang=fr',
    '/privacy?lang=fr',
    '/terms?lang=en',
  ])('announces a share image on %s', async (url) => {
    const { text } = await visit(url);
    const announced = /<meta property="og:image" content="([^"]*)"/.exec(text);
    expect(announced).not.toBeNull();
    const image = new URL(announced![1].replaceAll('&amp;', '&'));
    expect(image.origin).toBe(ORIGINS.site.origin);
    expect(image.pathname).toBe('/assets/share.jpg');
    expect(image.searchParams.get('lang')).toBe(url.slice(-2));
    expect(text).toContain(
      '<meta name="twitter:card" content="summary_large_image">',
    );

    const picture = await visit(`${image.pathname}${image.search}`);

    expect(picture.status).toBe(200);
    expect(picture.type).toBe('image/jpeg');
    expect(await sharp(picture.body as Buffer).metadata()).toMatchObject({
      width: 1200,
      height: 630,
    });
  });

  it('only loads files of its own origin, all of them available', async () => {
    const { text } = await visit('/');
    const sources = [
      ...text.matchAll(/<img[^>]* src="([^"]*)"/g),
      ...text.matchAll(/<script[^>]* src="([^"]*)"/g),
      ...text.matchAll(/<link rel="(?:stylesheet|icon)"[^>]* href="([^"]*)"/g),
    ].map(([, url]) => url);
    expect(sources.length).toBeGreaterThan(4);
    for (const url of sources) {
      expect(url).toMatch(/^\/assets\//);
      expect((await visit(url)).status, url).toBe(200);
    }
  });

  it.each(['fr', 'en'])(
    'links the legal pages in its footer in %s',
    async (locale) => {
      const { text } = await visit(`/?lang=${locale}`);
      const footer = text.slice(text.indexOf('<footer>'));
      expect(footer).toContain('<span>Atelier</span>');
      expect(footer).toMatch(/<nav aria-label="[^"]+">/);
      expect(
        [...footer.matchAll(/href="([^"]*)"/g)].map(([, url]) => url),
      ).toEqual(
        ['legal', 'privacy', 'terms'].map((page) => `/${page}?lang=${locale}`),
      );
      expect(footer).not.toContain('aria-current');
      for (const page of ['legal', 'privacy', 'terms']) {
        expect((await visit(`/${page}?lang=${locale}`)).status).toBe(200);
      }
    },
  );

  it.each([
    [
      '',
      'fr',
      'Inscription ouverte à tous avec un compte GitHub. Votre première connexion crée votre compte.',
      'Les inscriptions sont fermées',
    ],
    [
      '',
      'en',
      'Open to everyone with a GitHub account. Your first sign-in creates your account.',
      'Registration is closed',
    ],
    [
      'closed',
      'fr',
      'Les inscriptions sont fermées pour le moment. Les comptes existants se connectent toujours.',
      'Inscription ouverte',
    ],
    [
      'closed',
      'en',
      'Registration is closed for now. Existing accounts can still sign in.',
      'Open to everyone',
    ],
  ])(
    'says whether registration is open (%j, %s)',
    async (registration, locale, note, absent) => {
      const target = await createTestApp({ origins: ORIGINS, registration });
      try {
        const { text } = await visit(`/?lang=${locale}`, target);
        expect(text).toContain(note);
        expect(text).not.toContain(absent);
      } finally {
        await target.close();
      }
    },
  );

  it('shows the example portfolio in a frame', async () => {
    const { text } = await visit('/');
    expect(text).toContain('Un vrai portfolio fait avec Atelier');
    expect(text).toContain('<h3>Adrien</h3>');
    expect(text).toContain('Développeur web, je cherche une alternance');
    expect(text).toContain('pages.atelier.test:8080/firedrox');
    expect(text).toContain('href="/firedrox">Voir ce portfolio</a>');
    expect(text).toMatch(
      /<iframe name="example"[^>]* src="\/_example\/signature\?lang=fr"/,
    );
    expect(text).not.toContain('allow-top-navigation');
    expect(text).not.toContain('<div lang=');
  });

  it('frames the example in the template of its owner first', async () => {
    const { manager } = content.database;
    const commit = await manager.findOneByOrFail(Template, { slug: 'commit' });
    await manager.update(
      Portfolio,
      { username: 'firedrox' },
      { template: { id: commit.id } },
    );

    const { text } = await visit('/');

    expect(text).toContain('src="/_example/commit?lang=fr"');
    expect(text).toContain('data-template="commit" aria-current="true"');
  });

  it('offers the example in every template', async () => {
    const { text } = await visit('/');
    const offered = [
      ...text.matchAll(
        /href="\/_example\/([a-z-]+)\?lang=fr" target="example"/g,
      ),
    ].map(([, slug]) => slug);
    expect(offered.toSorted()).toEqual([
      'arum',
      'bureau',
      'commit',
      'minimal',
      'neon',
      'nuage',
      'signature',
    ]);
  });

  it('shows the example in the language of the visitor', async () => {
    const { text } = await visit('/?lang=en');
    expect(text).toContain('Web developer looking for a work-study placement');
    expect(text).toContain('href="/firedrox?lang=en">See this portfolio</a>');
    expect(text).toContain('src="/_example/signature?lang=en"');
  });

  it('announces the limits of the free plan from the plans table', async () => {
    const { manager } = content.database;
    const free = await manager.findOneByOrFail(Plan, { code: 'free' });
    await manager.update(Plan, 'free', {
      maxProjects: 7,
      maxBundleBytes: String(20 * 1024 * 1024),
      maxStorageBytes: String(300 * 1024 * 1024),
    });
    try {
      const { text } = await visit('/');
      expect(text).toContain('<b>7</b>');
      expect(text).toContain('<b>20 Mio</b>');
      expect(text).toContain('300 Mio');
    } finally {
      await manager.update(Plan, 'free', free);
    }
  });

  it('marks the language of an example that has no translation', async () => {
    await changeExample({ headline: { fr: 'Seulement en français' } });
    const { text } = await visit('/?lang=en');
    expect(text).toContain('<div lang="fr">');
    expect(text).toContain('Seulement en français');
    expect(text).toContain('A real portfolio made with Atelier');
  });

  it('hides the example when none is configured', async () => {
    const { status, text } = await visit('/', withoutExample);
    expect(status).toBe(200);
    expect(text).not.toContain('<iframe');
    expect(text).not.toContain('firedrox');
    expect(text).toContain('Créer mon portfolio');
  });

  it('hides an example that does not exist', async () => {
    const unknown = await withExample('nobody');
    const { status, text } = await visit('/', unknown);
    expect(status).toBe(200);
    expect(text).not.toContain('<iframe');
    expect(text).not.toContain('nobody');
    await unknown.close();
  });

  it.each(['draft', 'suspended'] as const)(
    'hides an example that is %s',
    async (status) => {
      await changeExample({ status });
      const response = await visit('/');
      expect(response.status).toBe(200);
      expect(response.text).not.toContain('<iframe');
      expect(response.text).not.toContain('firedrox');
    },
  );

  it('stays available when the example cannot be read', async () => {
    await changeExample({ config: { version: 1, achievements: 'yes' } });
    const { status, text } = await visit('/');
    expect(status).toBe(200);
    expect(text).not.toContain('<iframe');
  });

  it('logs only the reason when the query of the example fails', async () => {
    const query = 'SELECT `id` FROM `portfolios` WHERE `username` = ?';
    const failure = new QueryFailedError(
      query,
      ['firedrox'],
      Object.assign(new Error("Table 'portfolios' doesn't exist"), {
        code: 'ER_NO_SUCH_TABLE',
        sql: query,
        sqlMessage: "Table 'portfolios' doesn't exist",
      }),
    );
    vi.spyOn(app.get(PortfoliosService), 'getPublished').mockRejectedValueOnce(
      failure,
    );
    const log = vi.spyOn(Logger.prototype, 'error').mockReturnValue();
    const { status, text } = await visit('/');
    expect(status).toBe(200);
    expect(text).not.toContain('<iframe');
    expect(log.mock.calls).toEqual([
      ['The example portfolio could not be loaded: ER_NO_SUCH_TABLE'],
    ]);
  });

  it('displays hostile content of the example as text', async () => {
    await changeExample({ displayName: '<img src=x onerror=alert(1)>"' });
    const { text } = await visit('/');
    expect(text).toContain('&lt;img src=x onerror=alert(1)&gt;&#34;');
    expect(text).not.toContain('<img src=x');
  });
});
