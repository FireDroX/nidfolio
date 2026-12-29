import type { NestExpressApplication } from '@nestjs/platform-express';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { TEMPLATES_ROOT } from '../src/common/paths.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { Project } from '../src/projects/entities/project.entity.js';
import { createPublicId } from '../src/projects/public-id.js';
import type { StorageService } from '../src/storage/services/storage.service.js';
import { Template } from '../src/templates/entities/template.entity.js';
import { User } from '../src/users/entities/user.entity.js';
import { createTestApp } from './support/create-test-app.js';
import { FakeGithub, profile } from './support/fake-github.js';
import { readZip } from './support/read-zip.js';
import { signIn } from './support/sign-in.js';
import { openTestDatabase } from './support/test-database.js';
import { openTestStorage } from './support/test-storage.js';

const APP = 'http://app.localhost:5173';
const APP_HOST = 'app.localhost:5173';
const SITE_HOST = 'localhost:3000';
const APPEARANCE = '/api/portfolio/appearance';
const PUBLICATION = '/api/portfolio/publication';
const LINK_COPY = '/api/portfolio/link-copy';

const ROUTES = [
  ['patch', APPEARANCE],
  ['put', PUBLICATION],
  ['delete', PUBLICATION],
  ['put', LINK_COPY],
] as const;

const INVALID_CONFIG = { error: 'Invalid field', field: 'config' };
const UNAVAILABLE = { error: 'Template not available', field: 'template' };
const SUSPENDED = { error: 'This portfolio is suspended' };
const NOT_READY = 'Portfolio is not ready to be published';

const SETTINGS = {
  version: 1,
  mode: 'auto',
  colors: {
    dark: { accent: '#12ab34', bg: '#010203' },
    light: { accent: '#ab12cd' },
  },
  fonts: { display: 'dm-mono', text: 'inter' },
  pages: { about: true, projects: true, contact: false },
  achievements: true,
};

type Method = 'get' | 'post' | 'patch' | 'put' | 'delete';

interface Student {
  id: number;
  access: string;
}

interface Owner extends Student {
  portfolioId: number;
  username: string;
  game: string;
}

interface Description {
  status: string;
  template: { slug: string; name: string; defaults: unknown };
  config: unknown;
  firstPublishedAt: string | null;
}

function defaultsOf(slug: string) {
  const { mode, colors, fonts } = JSON.parse(
    readFileSync(path.join(TEMPLATES_ROOT, slug, 'theme.json'), 'utf8'),
  ) as Record<string, unknown>;
  return { mode, colors, fonts };
}

describe('appearance and publication', () => {
  let app: NestExpressApplication;
  let database: DataSource;
  let storage: StorageService;
  let templates: Template[];
  let github: FakeGithub;
  let students = 0;
  let visitors = 0;

  function nextIp(): string {
    visitors += 1;
    return `10.7.${Math.floor(visitors / 250)}.${visitors % 250}`;
  }

  function api(method: Method, url: string, cookie?: string): request.Test {
    const test = request(app.getHttpServer())
      [method](url)
      .set('Host', APP_HOST)
      .set('Origin', APP)
      .set('X-Forwarded-For', nextIp());
    return cookie ? test.set('Cookie', cookie) : test;
  }

  function appearance({ access }: Student, body: object): request.Test {
    return api('patch', APPEARANCE, access).send(body);
  }

  function publish({ access }: Student): request.Test {
    return api('put', PUBLICATION, access);
  }

  function unpublish({ access }: Student): request.Test {
    return api('delete', PUBLICATION, access);
  }

  async function describeOwn({ access }: Student): Promise<Description> {
    const response = await api('get', '/api/portfolio', access).expect(200);
    return response.body as Description;
  }

  async function exportedDate({ access }: Student): Promise<string | null> {
    const response = await api('get', '/api/account/export', access)
      .buffer(true)
      .parse((stream, done) => {
        buffer(stream as unknown as Readable).then(
          (body) => done(null, body),
          (error: Error) => done(error, null),
        );
      })
      .expect(200);
    const entries = await readZip(response.body as Buffer);
    const data = JSON.parse(entries.get('data.json')!.toString()) as {
      portfolio: { firstPublishedAt: string | null };
    };
    return data.portfolio.firstPublishedAt;
  }

  function copyLink({ access }: Student): request.Test {
    return api('put', LINK_COPY, access);
  }

  function open(url: string, host = SITE_HOST): request.Test {
    return request(app.getHttpServer()).get(url).set('Host', host);
  }

  function publicUrls({ username, game }: Owner) {
    return [
      [`/${username}`, SITE_HOST],
      [`/assets/portfolios/${username}/avatar`, SITE_HOST],
      [`/assets/projects/${game}/image`, SITE_HOST],
      ['/', `${game}.projects.localhost:3000`],
    ] as const;
  }

  async function visitAll(owner: Owner, status: number): Promise<void> {
    for (const [url, host] of publicUrls(owner)) {
      const response = await open(url, host);
      expect(response.status, `${host}${url}`).toBe(status);
      const cache = response.headers['cache-control'];
      expect(cache, `${host}${url}`).toMatch(/^no-(cache|store)$/);
    }
  }

  async function styleOf(url: string): Promise<string> {
    const { text } = await open(url).expect(200);
    const blocks = [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)];
    expect(blocks).toHaveLength(1);
    return blocks[0][1];
  }

  async function createStudent(): Promise<Student> {
    students += 1;
    const email = `appearance-${students}@example.org`;
    const access = await signIn(
      app,
      github,
      profile(3000 + students, `appearance-${students}`, email),
      nextIp(),
    );
    const { id } = await database.manager.findOneByOrFail(User, { email });
    return { id, access };
  }

  async function store(key: string, content: string): Promise<void> {
    await storage.upload(key, Buffer.from(content), 'application/octet-stream');
  }

  async function createOwner(template = 'signature'): Promise<Owner> {
    const student = await createStudent();
    const username = `owner-${students}`;
    await api('post', '/api/portfolio', student.access)
      .send({ username, template, acceptsTerms: true })
      .expect(201);
    const { id: portfolioId } = await database.manager.findOneByOrFail(
      Portfolio,
      { userId: student.id },
    );
    const game = createPublicId();
    const folder = `portfolios/${portfolioId}/projects/${game}`;
    const avatarKey = `portfolios/${portfolioId}/avatar-0a1b2c3d4e5f.png`;
    const imageKey = `${folder}/image-0a1b2c3d4e5f.webp`;
    const bundleKey = `${folder}/bundle-0a1b2c3d4e5f`;
    await store(avatarKey, 'avatar');
    await store(imageKey, 'image');
    await store(`${bundleKey}/index.html`, 'index');
    await database.manager.update(Portfolio, portfolioId, { avatarKey });
    await database.manager.insert(Project, {
      publicId: game,
      portfolioId,
      slug: 'game',
      source: 'static',
      name: 'Game',
      description: { fr: 'Jeu' },
      stack: [],
      contributors: [],
      imageKey,
      bundleKey,
      published: true,
    });
    return { ...student, portfolioId, username, game };
  }

  function row({ portfolioId }: Owner): Promise<Portfolio> {
    return database.manager.findOneByOrFail(Portfolio, { id: portfolioId });
  }

  function change(
    { portfolioId }: Owner,
    changes: Parameters<DataSource['manager']['update']>[2],
  ) {
    return database.manager.update(Portfolio, portfolioId, changes);
  }

  async function age({ portfolioId }: Owner): Promise<void> {
    await database.query(
      "UPDATE portfolios SET updated_at = '2020-01-01 00:00:00' WHERE id = ?",
      [portfolioId],
    );
  }

  function changeTemplate(
    slug: string,
    changes: Partial<Pick<Template, 'available' | 'minPlan'>>,
  ) {
    return database.manager.update(Template, { slug }, changes);
  }

  async function emptyStorage(): Promise<void> {
    await storage.deleteMany(await storage.listKeys('portfolios/'));
  }

  beforeAll(async () => {
    database = await openTestDatabase();
    storage = await openTestStorage();
    templates = await database.manager.find(Template);
    app = await createTestApp({ origins: {}, trustProxyHops: 1 });
    await app.listen(0);
  });

  beforeEach(async () => {
    github = new FakeGithub();
    vi.stubGlobal('fetch', github.fetch);
    await database.manager.deleteAll(User);
    await emptyStorage();
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    for (const { id, available, minPlan } of templates) {
      await database.manager.update(Template, id, { available, minPlan });
    }
  });

  afterAll(async () => {
    await database.manager.deleteAll(User);
    await emptyStorage();
    await app.close();
    await database.destroy();
  });

  it.each(ROUTES)('requires a session to %s %s', async (method, url) => {
    for (const cookie of [undefined, 'accessToken=forged']) {
      const response = await api(method, url, cookie);
      expect(response.status).toBe(401);
      expect(response.headers['cache-control']).toBe('no-store');
    }
  });

  it.each(ROUTES)('refuses %s %s from another origin', async (method, url) => {
    const owner = await createOwner();
    await change(owner, {
      status: method === 'delete' || url === LINK_COPY ? 'published' : 'draft',
    });
    const before = await row(owner);
    for (const origin of ['', 'https://evil.example']) {
      const response = await request(app.getHttpServer())
        [method](url)
        .set('Host', APP_HOST)
        .set('Origin', origin)
        .set('X-Forwarded-For', nextIp())
        .set('Cookie', owner.access)
        .send(method === 'patch' ? { config: SETTINGS } : undefined);
      expect(response.status).toBe(403);
    }
    expect(await row(owner)).toEqual(before);
  });

  it.each(ROUTES)('answers 404 to %s %s without a portfolio', async (...to) => {
    const [method, url] = to;
    const { access } = await createStudent();
    const test = api(method, url, access);
    const response = await (method === 'patch'
      ? test.send({ config: { version: 1 } })
      : test);
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Portfolio not found' });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  describe('settings', () => {
    const color = (accent: string) => ({
      version: 1,
      colors: { dark: { accent } },
    });

    it.each([
      ['an unknown property', { version: 1, css: 'body{}' }],
      ['an unknown palette', { version: 1, colors: { sepia: {} } }],
      ['an unknown color', { version: 1, colors: { dark: { link: '#000' } } }],
      ['an unknown font slot', { version: 1, fonts: { code: 'inter' } }],
      ['an unknown page', { version: 1, pages: { blog: false } }],
      ['the home page', { version: 1, pages: { home: false } }],
      ['a short color', color('#fff')],
      ['a capital color', color('#FFFFFF')],
      ['a color name', color('red')],
      ['a rule after a color', color('#000000;}body{display:none')],
      ['markup', color('</style><script>')],
      ['a new line after a color', color('#000000\n')],
      ['an unknown font', { version: 1, fonts: { text: 'Comic Sans' } }],
      ['an unknown mode', { version: 1, mode: 'dark}body{' }],
      ['4,000 characters too many', { version: 1, css: 'a'.repeat(4000) }],
      ['no version', { mode: 'dark' }],
      ['no settings', null],
      ['a text', 'dark'],
    ])('refuses %s and saves nothing', async (_case, config) => {
      const owner = await createOwner();
      const before = await row(owner);
      const response = await appearance(owner, { config });
      expect(response.status).toBe(400);
      expect(response.body).toEqual(INVALID_CONFIG);
      expect(await row(owner)).toEqual(before);
    });

    it.each([
      `{"version":1,"__proto__":{"mode":"dark"}}`,
      `{"version":1,"css":${'['.repeat(40_000)}${']'.repeat(40_000)}}`,
    ])('refuses a hostile document', async (config) => {
      const owner = await createOwner();
      const before = await row(owner);
      const response = await api('patch', APPEARANCE, owner.access)
        .set('Content-Type', 'application/json')
        .send(`{"config":${config}}`);
      expect(response.status).toBe(400);
      expect(response.body).toEqual(INVALID_CONFIG);
      expect(await row(owner)).toEqual(before);
    });

    it.each([
      [{}, undefined],
      [{ status: 'published' }, 'status'],
      [{ firstPublishedAt: null }, 'firstPublishedAt'],
      [{ template: 3 }, 'template'],
      [{ template: 'a'.repeat(41) }, 'template'],
    ])('refuses the body %j', async (body, field) => {
      const owner = await createOwner();
      const before = await row(owner);
      const response = await appearance(owner, body);
      expect(response.status).toBe(400);
      expect((response.body as { field?: string }).field).toBe(field);
      expect(await row(owner)).toEqual(before);
    });

    it('saves nothing when only the template is valid', async () => {
      const owner = await createOwner('signature');
      const before = await row(owner);
      await appearance(owner, {
        template: 'minimal',
        config: color('red'),
      }).expect(400, INVALID_CONFIG);
      await appearance(owner, {
        template: 'unknown',
        config: SETTINGS,
      }).expect(400, UNAVAILABLE);
      expect(await row(owner)).toEqual(before);
    });

    it('replaces the settings and writes them in the style block', async () => {
      const owner = await createOwner();
      await publish(owner).expect(200);

      const response = await appearance(owner, { config: SETTINGS });
      expect(response.status).toBe(200);
      expect(response.headers['cache-control']).toBe('no-store');
      expect((response.body as Description).config).toEqual(SETTINGS);
      expect((await row(owner)).config).toEqual(SETTINGS);

      const style = await styleOf(`/${owner.username}`);
      expect(style).toMatch(/^:root\{color-scheme:dark light;/);
      for (const declaration of [
        '--accent:#12ab34',
        '--bg:#010203',
        '--accent:#ab12cd',
        '--font-display:DM Mono, ui-monospace',
        '--font-text:Inter, system-ui',
      ]) {
        expect(style).toContain(declaration);
      }

      await appearance(owner, { config: { version: 1 } }).expect(200);
      expect((await row(owner)).config).toEqual({ version: 1 });
      const reset = await styleOf(`/${owner.username}`);
      expect(reset).not.toMatch(/#12ab34|#010203|#ab12cd|DM Mono/);
    });

    it('can still be changed while suspended', async () => {
      const owner = await createOwner();
      await change(owner, { status: 'suspended' });
      await appearance(owner, { config: SETTINGS }).expect(200);
      expect(await row(owner)).toMatchObject({
        status: 'suspended',
        config: SETTINGS,
      });
    });
  });

  describe('template', () => {
    it('changes without touching the content or the settings', async () => {
      const owner = await createOwner('signature');
      await appearance(owner, { config: SETTINGS }).expect(200);
      const before = await row(owner);
      const projects = await database.manager.find(Project);

      const response = await appearance(owner, { template: 'minimal' });
      expect(response.status).toBe(200);
      expect((response.body as Description).template).toEqual({
        slug: 'minimal',
        name: 'Minimal',
        defaults: defaultsOf('minimal'),
      });
      const after = await row(owner);
      expect(after.templateId).not.toBe(before.templateId);
      expect(after).toEqual({
        ...before,
        templateId: after.templateId,
        updatedAt: after.updatedAt,
      });
      expect(await database.manager.find(Project)).toEqual(projects);
    });

    it.each([
      ['unknown', 'unknown', {}],
      ['withdrawn', 'minimal', { available: false }],
      ['reserved to another plan', 'minimal', { minPlan: 'pro' }],
    ])('refuses a template that is %s', async (_case, slug, changes) => {
      const owner = await createOwner('signature');
      if (slug !== 'unknown') {
        await changeTemplate(slug, changes);
      }
      const before = await row(owner);
      const response = await appearance(owner, { template: slug });
      expect(response.status).toBe(400);
      expect(response.body).toEqual(UNAVAILABLE);
      expect(await row(owner)).toEqual(before);
    });

    it.each([{ available: false }, { minPlan: 'pro' }])(
      'stays usable by those who have it after %j',
      async (changes) => {
        const owner = await createOwner('minimal');
        await changeTemplate('minimal', changes);

        const response = await appearance(owner, {
          template: 'minimal',
          config: SETTINGS,
        });
        expect(response.status).toBe(200);
        expect((response.body as Description).template.defaults).toEqual(
          defaultsOf('minimal'),
        );
        expect((await describeOwn(owner)).template.defaults).toEqual(
          defaultsOf('minimal'),
        );
        await api('post', '/api/portfolio/preview', owner.access)
          .send({ template: 'minimal' })
          .expect(201);
        await publish(owner).expect(200);
        await open(`/${owner.username}`).expect(200);

        await appearance(owner, { template: 'signature' }).expect(200);
        await appearance(owner, { template: 'minimal' }).expect(
          400,
          UNAVAILABLE,
        );
      },
    );

    it('gives the defaults of every template', async () => {
      const { access } = await createStudent();
      const response = await api('get', '/api/templates', access).expect(200);
      expect(response.body).toEqual([
        {
          slug: 'signature',
          name: 'Signature',
          defaults: defaultsOf('signature'),
        },
        { slug: 'minimal', name: 'Minimal', defaults: defaultsOf('minimal') },
        { slug: 'neon', name: 'Néon', defaults: defaultsOf('neon') },
        { slug: 'commit', name: 'Commit', defaults: defaultsOf('commit') },
        { slug: 'nuage', name: 'Nuage', defaults: defaultsOf('nuage') },
        { slug: 'bureau', name: 'Bureau', defaults: defaultsOf('bureau') },
        { slug: 'arum', name: 'Arum', defaults: defaultsOf('arum') },
      ]);
    });
  });

  describe('publication', () => {
    it('shows the portfolio, then hides it at the next request', async () => {
      const owner = await createOwner();
      await visitAll(owner, 404);

      const published = await publish(owner);
      expect(published.status).toBe(200);
      expect(published.headers['cache-control']).toBe('no-store');
      expect((published.body as Description).status).toBe('published');
      await visitAll(owner, 200);

      const drafted = await unpublish(owner);
      expect(drafted.status).toBe(200);
      expect((drafted.body as Description).status).toBe('draft');
      await visitAll(owner, 404);
    });

    it('dates the first publication once', async () => {
      const owner = await createOwner();
      expect((await describeOwn(owner)).firstPublishedAt).toBeNull();

      const before = Date.now() - 1000;
      const published = await publish(owner).expect(200);
      const first = (published.body as Description).firstPublishedAt!;
      expect(Date.parse(first)).toBeGreaterThanOrEqual(before);
      expect(Date.parse(first)).toBeLessThanOrEqual(Date.now() + 1000);

      const old = new Date('2025-03-04T05:06:07Z');
      await change(owner, { firstPublishedAt: old });
      const drafted = await unpublish(owner).expect(200);
      expect((drafted.body as Description).firstPublishedAt).toBe(
        old.toISOString(),
      );
      const again = await publish(owner).expect(200);
      expect((again.body as Description).firstPublishedAt).toBe(
        old.toISOString(),
      );
      expect((await row(owner)).firstPublishedAt).toEqual(old);
    });

    it('puts that date in the export of the account', async () => {
      const owner = await createOwner();
      expect(await exportedDate(owner)).toBeNull();
      const published = await publish(owner).expect(200);
      expect(await exportedDate(owner)).toBe(
        (published.body as Description).firstPublishedAt,
      );
    });

    it('changes nothing the second time', async () => {
      const owner = await createOwner();
      await publish(owner).expect(200);
      await age(owner);
      const published = await row(owner);
      await publish(owner).expect(200);
      expect(await row(owner)).toEqual(published);

      await unpublish(owner).expect(200);
      await age(owner);
      const drafted = await row(owner);
      await unpublish(owner).expect(200);
      expect(await row(owner)).toEqual(drafted);
    });

    it('never invents a date for a portfolio already published', async () => {
      const owner = await createOwner();
      await change(owner, { status: 'published' });
      for (let cycle = 0; cycle < 2; cycle += 1) {
        await unpublish(owner).expect(200);
        const published = await publish(owner).expect(200);
        expect(published.body).toMatchObject({
          status: 'published',
          firstPublishedAt: null,
        });
        expect(published.body).not.toHaveProperty('firstPublicationUndated');
        expect((await row(owner)).firstPublishedAt).toBeNull();
        expect(await exportedDate(owner)).toBeNull();
      }
    });

    it('leaves a suspended portfolio suspended, and says why', async () => {
      const owner = await createOwner();
      await change(owner, { status: 'suspended' });
      const before = await row(owner);
      for (const response of [await publish(owner), await unpublish(owner)]) {
        expect(response.status).toBe(403);
        expect(response.body).toEqual(SUSPENDED);
      }
      expect(await row(owner)).toEqual(before);
      await visitAll(owner, 404);
    });

    it.each([
      [{ headline: { en: 'Hello' } }, ['headline']],
      [{ displayName: '   ' }, ['displayName']],
      [{ displayName: '', headline: { fr: ' ' } }, ['displayName', 'headline']],
    ])('says what is missing from %j', async (changes, missing) => {
      const owner = await createOwner();
      await change(owner, changes);
      const response = await publish(owner);
      expect(response.status).toBe(409);
      expect(response.body).toEqual({ error: NOT_READY, missing });
      expect(await row(owner)).toMatchObject({
        status: 'draft',
        firstPublishedAt: null,
      });
      await open(`/${owner.username}`).expect(404);
    });
  });

  describe('link copy', () => {
    it('dates the first copy once, through unpublishing', async () => {
      const owner = await createOwner();
      await publish(owner).expect(200);
      expect((await row(owner)).linkCopiedAt).toBeNull();

      const before = Date.now() - 1000;
      const response = await copyLink(owner);
      expect(response.status).toBe(204);
      expect(response.text).toBe('');
      expect(response.headers['cache-control']).toBe('no-store');
      const { linkCopiedAt } = await row(owner);
      expect(linkCopiedAt!.getTime()).toBeGreaterThanOrEqual(before);
      expect(linkCopiedAt!.getTime()).toBeLessThanOrEqual(Date.now() + 1000);

      const old = new Date('2025-03-04T05:06:07Z');
      await change(owner, { linkCopiedAt: old });
      await copyLink(owner).expect(204);
      await unpublish(owner).expect(200);
      await copyLink(owner).expect(204);
      await publish(owner).expect(200);
      await copyLink(owner).expect(204);
      expect((await row(owner)).linkCopiedAt).toEqual(old);
      expect(await describeOwn(owner)).not.toHaveProperty('linkCopiedAt');
    });

    it.each(['draft', 'suspended'] as const)(
      'records nothing for a %s portfolio',
      async (status) => {
        const owner = await createOwner();
        await change(owner, { status });
        const before = await row(owner);
        await copyLink(owner).expect(204);
        expect(await row(owner)).toEqual(before);
      },
    );
  });

  it('never changes the portfolio of another account', async () => {
    const owner = await createOwner('signature');
    const other = await createOwner('signature');
    await publish(owner).expect(200);
    const before = await row(owner);

    await appearance(other, { template: 'minimal', config: SETTINGS }).expect(
      200,
    );
    await publish(other).expect(200);
    await copyLink(other).expect(204);
    await unpublish(other).expect(200);
    await appearance(other, { config: SETTINGS, userId: owner.id }).expect(400);

    expect(await row(owner)).toEqual(before);
  });
});
