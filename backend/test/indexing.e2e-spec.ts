import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { PortfoliosService } from '../src/portfolios/services/portfolios.service.js';
import { Project } from '../src/projects/entities/project.entity.js';
import type { LegalDetails } from '../src/rendering/interfaces/legal.interface.js';
import {
  LANDING_MESSAGES,
  LEGAL_MESSAGES,
  MESSAGES,
} from '../src/rendering/messages/messages.js';
import {
  LEGAL_PAGES,
  SITEMAP_LIFETIME_MS,
} from '../src/rendering/rendering.constants.js';
import { User } from '../src/users/entities/user.entity.js';
import { createTestApp } from './support/create-test-app.js';
import { type DomDocument, parseDocument } from './support/parse-document.js';
import { type DemoContent, openDemoContent } from './support/seed-demos.js';

const SITE = 'http://localhost:3000';
const SITE_HOST = 'localhost:3000';
const APP_HOST = 'app.localhost:5173';
const XHTML = 'http://www.w3.org/1999/xhtml';
const ROBOTS = 'noindex, nofollow';
const HOSTILE_SLUG = `r&d<'"`;

const PAGES = ['', '/about', '/projects', '/contact'];
const FIREDROX = [
  ...PAGES,
  '/projects/nestwiki',
  '/projects/orbite',
  '/projects/pokeflip-v2',
  '/projects/homelab',
].flatMap((path) => [
  `${SITE}/firedrox${path}`,
  `${SITE}/firedrox${path}?lang=en`,
]);
const DEMO = [
  ...PAGES,
  '/projects/paires',
  '/projects/pellicule',
  '/projects/covoit-campus',
  '/projects/agenda-iut',
].map((path) => `${SITE}/demo${path}`);

const BIOS = {
  fr: 'Étudiant à l’ESGI Paris, je construis en React et Node.js. Mes projets tournent en ligne : essayez-les.',
  en: 'I study at ESGI Paris and build with React and Node.js. My projects run online: try them.',
};

interface Listed {
  address: string;
  alternates: [string, string][];
}

function parseXml(xml: string): DomDocument {
  return parseDocument(xml, 'application/xml');
}

function locations(document: DomDocument): string[] {
  return [...document.getElementsByTagName('loc')].map(
    (element) => element.textContent,
  );
}

function readHead(html: string) {
  const document = parseDocument(html, 'text/html');
  const read = (selector: string, name: string) =>
    document.querySelector(selector)?.getAttribute(name) ?? null;
  return {
    title: document.title,
    description: read('meta[name="description"]', 'content'),
    robots: read('meta[name="robots"]', 'content'),
    canonical: read('link[rel="canonical"]', 'href'),
    alternates: [...document.querySelectorAll('link[hreflang]')].map((link) => [
      link.getAttribute('hreflang')!,
      link.getAttribute('href')!,
    ]),
  };
}

describe('indexing', () => {
  let app: NestExpressApplication;
  let outside: NestExpressApplication;
  let content: DemoContent;
  let now = Date.now();

  function open(url: string, host = SITE_HOST, target = app) {
    return request(target.getHttpServer())
      .get(url)
      .set('Host', host)
      .buffer(true);
  }

  async function readXml(url: string): Promise<DomDocument> {
    const response = await open(url).expect(200);
    return parseXml(response.text);
  }

  async function readSitemap(): Promise<Listed[]> {
    const files = locations(await readXml('/sitemap.xml'));
    const listed: Listed[] = [];
    for (const file of files) {
      const document = await readXml(new URL(file).pathname);
      for (const url of document.getElementsByTagName('url')) {
        listed.push({
          address: url.getElementsByTagName('loc')[0].textContent,
          alternates: [...url.getElementsByTagNameNS(XHTML, 'link')].map(
            (link) => [
              link.getAttribute('hreflang')!,
              link.getAttribute('href')!,
            ],
          ),
        });
      }
    }
    return listed;
  }

  async function listAddresses(): Promise<string[]> {
    return (await readSitemap()).map(({ address }) => address);
  }

  function changeDemo(
    changes: Omit<Partial<Portfolio>, 'config' | 'template'> & {
      config?: object;
    },
  ): Promise<unknown> {
    return content.database.manager.update(
      Portfolio,
      { username: 'demo' },
      changes,
    );
  }

  function writeSlug(slug: string, unchecked: string): Promise<void> {
    return content.database.transaction(async (manager) => {
      await manager.query('SET SESSION check_constraint_checks = 0');
      try {
        await manager.update(Project, { slug }, { slug: unchecked });
      } finally {
        await manager.query('SET SESSION check_constraint_checks = 1');
      }
    });
  }

  beforeAll(async () => {
    content = await openDemoContent();
    await content.database.manager.deleteAll(User);
    await content.seedAll();
    app = await createTestApp({ origins: { isProduction: true } });
    outside = await createTestApp({ origins: {} });
  });

  beforeEach(() => {
    now += SITEMAP_LIFETIME_MS;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    return content.seedAll();
  });

  afterAll(async () => {
    await app.close();
    await outside.close();
    await content.close();
  });

  describe('sitemap', () => {
    it('is an index of its files', async () => {
      const response = await open('/sitemap.xml').expect(200);
      expect(response.headers['content-type']).toBe(
        'application/xml; charset=utf-8',
      );
      expect(response.headers['cache-control']).toBe('no-cache');
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      const document = parseXml(response.text);
      expect(document.documentElement.tagName).toBe('sitemapindex');
      expect(locations(document)).toEqual([`${SITE}/sitemap-1.xml`]);
    });

    it('lists the published pages and projects in their languages', async () => {
      const listed = await readSitemap();
      expect(listed.map(({ address }) => address)).toEqual([
        ...FIREDROX,
        ...DEMO,
      ]);
      expect(listed[1]).toEqual({
        address: `${SITE}/firedrox?lang=en`,
        alternates: [
          ['fr', `${SITE}/firedrox`],
          ['en', `${SITE}/firedrox?lang=en`],
        ],
      });
      expect(listed[FIREDROX.length].alternates).toEqual([]);
    });

    it.each(['draft', 'suspended'] as const)(
      'leaves out a %s portfolio',
      async (status) => {
        await changeDemo({ status });
        expect(await listAddresses()).toEqual(FIREDROX);
      },
    );

    it('leaves out hidden pages and hidden projects', async () => {
      await changeDemo({
        config: { version: 1, pages: { about: false, contact: false } },
      });
      await content.database.manager.update(
        Project,
        { slug: 'pellicule' },
        { published: false },
      );
      expect((await listAddresses()).slice(FIREDROX.length)).toEqual(
        DEMO.filter((address) => !/about|contact|pellicule/.test(address)),
      );
    });

    it('leaves out the projects of a hidden projects page', async () => {
      await changeDemo({ config: { version: 1, pages: { projects: false } } });
      expect((await listAddresses()).slice(FIREDROX.length)).toEqual(
        DEMO.filter((address) => !address.includes('projects')),
      );
    });

    it('drops an unpublished portfolio after one hour at most', async () => {
      const { userId } = await content.database.manager.findOneByOrFail(
        Portfolio,
        { username: 'demo' },
      );
      expect(await listAddresses()).toContain(`${SITE}/demo`);
      await app.get(PortfoliosService).unpublish(userId);

      now += SITEMAP_LIFETIME_MS - 1;
      expect(await listAddresses()).toContain(`${SITE}/demo`);

      now += 1;
      expect(await listAddresses()).toEqual(FIREDROX);
    });

    it('only lists pages that answer, indexable, canonical and linked alike', async () => {
      await writeSlug('orbite', HOSTILE_SLUG);
      const listed = await readSitemap();
      expect(listed).toHaveLength(FIREDROX.length + DEMO.length);
      expect(listed.map(({ address }) => address)).toContain(
        `${SITE}/firedrox/projects/r&d%3C'%22`,
      );
      for (const { address, alternates } of listed) {
        const { pathname, search } = new URL(address);
        const response = await open(`${pathname}${search}`);
        expect(response.status, address).toBe(200);
        expect(response.headers['x-robots-tag'], address).toBeUndefined();
        const head = readHead(response.text);
        expect(head.robots, address).toBeNull();
        expect(head.canonical).toBe(address);
        expect(head.alternates, address).toEqual(alternates);
      }
    });

    it('is compressed for who accepts it', async () => {
      const zipped = await open('/sitemap-1.xml').expect(200);
      expect(zipped.headers['content-encoding']).toBe('gzip');
      expect(zipped.headers.vary).toBe('Accept-Encoding');

      const plain = await open('/sitemap-1.xml')
        .set('Accept-Encoding', 'identity')
        .expect(200);
      expect(plain.headers['content-encoding']).toBeUndefined();
      expect(plain.headers.vary).toBe('Accept-Encoding');
      expect(plain.headers['content-type']).toBe(
        'application/xml; charset=utf-8',
      );
      expect(plain.text).toBe(zipped.text);
      expect(Number(plain.headers['content-length'])).toBeGreaterThan(
        Number(zipped.headers['content-length']),
      );
    });

    it.each(['/sitemap.xml', '/sitemap-1.xml', '/robots.txt'])(
      'answers HEAD on %s',
      async (url) => {
        const response = await request(app.getHttpServer())
          .head(url)
          .set('Host', SITE_HOST);
        expect(response.status).toBe(200);
        expect(Number(response.headers['content-length'])).toBeGreaterThan(0);
      },
    );

    it.each([
      '/sitemap-99.xml',
      '/sitemap-0.xml',
      '/sitemap-01.xml',
      '/sitemap-one.xml',
      '/sitemap-100000.xml',
    ])('answers 404 to %s', async (url) => {
      const response = await open(url).expect(404);
      expect(response.text).toContain('Page introuvable');
    });
  });

  describe('robots.txt', () => {
    it('gives the sitemap in production', async () => {
      const response = await open('/robots.txt').expect(200);
      expect(response.headers['content-type']).toBe(
        'text/plain; charset=utf-8',
      );
      expect(response.headers['cache-control']).toBe('no-cache');
      expect(response.text).toBe(
        `User-agent: *\nDisallow:\n\nSitemap: ${SITE}/sitemap.xml\n`,
      );
    });

    it('lets everything be crawled outside production, without sitemap', async () => {
      const response = await open('/robots.txt', SITE_HOST, outside);
      expect(response.status).toBe(200);
      expect(response.text).toBe('User-agent: *\nDisallow:\n');
    });
  });

  describe('X-Robots-Tag', () => {
    const projectHost = async (slug: string) => {
      const { publicId } = await content.database.manager.findOneByOrFail(
        Project,
        { slug },
      );
      return `${publicId}.projects.localhost:3000`;
    };

    it.each([
      ['a file', '/', 200],
      ['a missing file', '/missing.js', 404],
      ['a malformed address', '/%', 400],
    ])('is on %s of a project', async (_name, url, status) => {
      const response = await open(url, await projectHost('orbite'));
      expect(response.status).toBe(status);
      expect(response.headers['x-robots-tag']).toBe(ROBOTS);
    });

    it('is on the redirect and the preflight of a project', async () => {
      const host = await projectHost('orbite');
      const redirect = await open('/', host).set('Sec-Fetch-Dest', 'document');
      expect(redirect.status).toBe(302);
      expect(redirect.headers['x-robots-tag']).toBe(ROBOTS);

      const preflight = await request(app.getHttpServer())
        .options('/')
        .set('Host', host);
      expect(preflight.status).toBe(204);
      expect(preflight.headers['x-robots-tag']).toBe(ROBOTS);
    });

    it.each([
      ['/api/health', 200],
      ['/api/unknown', 404],
      ['/api/auth/me', 401],
      ['/login', 404],
    ])('is on %s of the application', async (url, status) => {
      const response = await open(url, APP_HOST);
      expect(response.status).toBe(status);
      expect(response.headers['x-robots-tag']).toBe(ROBOTS);
    });

    it.each([
      ['/firedrox', 200],
      ['/', 200],
      ['/legal', 200],
      ['/privacy', 200],
      ['/terms', 200],
      ['/assets/platform/fonts.css', 200],
      ['/nobody', 404],
      ['/sitemap.xml', 200],
    ])('is on %s outside production', async (url, status) => {
      const response = await open(url, SITE_HOST, outside);
      expect(response.status).toBe(status);
      expect(response.headers['x-robots-tag']).toBe(ROBOTS);
    });

    it.each(['/firedrox', '/', '/legal', '/privacy', '/terms'])(
      'is not on %s in production',
      async (url) => {
        const response = await open(url).expect(200);
        expect(response.headers['x-robots-tag']).toBeUndefined();
      },
    );
  });

  describe('titles and descriptions', () => {
    const ORBIT = {
      fr: 'Un jeu d’adresse à un seul bouton, écrit en JavaScript sans bibliothèque : changez d’orbite pour attraper les éclats et éviter les débris. Le meilleur score…',
      en: 'A one-button skill game written in JavaScript without any library: switch orbits to catch the sparks and avoid the debris. The best score is kept in the…',
    };

    it.each([
      [
        'fr',
        '',
        'Adrien · Développeur web, je cherche une alternance',
        BIOS.fr,
      ],
      [
        'en',
        '',
        'Adrien · Web developer looking for a work-study placement',
        BIOS.en,
      ],
      ['fr', '/about', 'À propos · Adrien', BIOS.fr],
      ['en', '/about', 'About · Adrien', BIOS.en],
      ['fr', '/projects', 'Projets · Adrien', BIOS.fr],
      ['en', '/projects', 'Projects · Adrien', BIOS.en],
      ['fr', '/projects/orbite', 'Orbite · Adrien', ORBIT.fr],
      ['en', '/projects/orbite', 'Orbite · Adrien', ORBIT.en],
      ['fr', '/contact', 'Contact · Adrien', BIOS.fr],
      ['en', '/contact', 'Contact · Adrien', BIOS.en],
      [
        'fr',
        '/achievements',
        'Achievements · Adrien',
        MESSAGES.fr.achievements_text,
      ],
      [
        'en',
        '/achievements',
        'Achievements · Adrien',
        MESSAGES.en.achievements_text,
      ],
    ])('are in %s on /firedrox%s', async (locale, path, title, description) => {
      const response = await open(`/firedrox${path}?lang=${locale}`);
      expect(readHead(response.text)).toMatchObject({ title, description });
    });

    it.each(['fr', 'en'] as const)(
      'are in %s on the product pages',
      async (locale) => {
        const home = await open(`/?lang=${locale}`).expect(200);
        expect(readHead(home.text)).toMatchObject({
          title: LANDING_MESSAGES[locale].title('Example'),
          description: LANDING_MESSAGES[locale].description,
        });
        for (const page of LEGAL_PAGES) {
          const response = await open(`/${page}?lang=${locale}`).expect(200);
          const { title, description } = LEGAL_MESSAGES[locale].documents[page](
            {
              appName: 'Example',
            } as LegalDetails,
          );
          expect(readHead(response.text), page).toMatchObject({
            title: `${title} · Example`,
            description,
          });
        }
      },
    );
  });
});
