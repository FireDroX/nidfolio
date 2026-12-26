import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { Project } from '../src/projects/entities/project.entity.js';
import { createPublicId } from '../src/projects/public-id.js';
import type { StorageService } from '../src/storage/services/storage.service.js';
import { User } from '../src/users/entities/user.entity.js';
import { createTestApp } from './support/create-test-app.js';
import { FakeGithub, profile } from './support/fake-github.js';
import { signIn } from './support/sign-in.js';
import { openTestDatabase } from './support/test-database.js';
import { openTestStorage } from './support/test-storage.js';

const APP = 'http://app.localhost:5173';
const APP_HOST = 'app.localhost:5173';
const SITE = 'http://localhost:3000';
const SITE_HOST = 'localhost:3000';
const PREVIEW = '/api/portfolio/preview';
const PAGES = [
  '',
  '/about',
  '/projects',
  '/projects/game',
  '/projects/game/play',
  '/contact',
  '/achievements',
];
const FIFTEEN_MINUTES = 15 * 60 * 1000;

interface Student {
  id: number;
  access: string;
}

interface Draft extends Student {
  portfolioId: number;
  username: string;
  game: string;
  hidden: string;
}

describe('private preview', () => {
  let app: NestExpressApplication;
  let database: DataSource;
  let storage: StorageService;
  let github: FakeGithub;
  let students = 0;
  let visitors = 0;

  function nextIp(): string {
    visitors += 1;
    return `10.3.${Math.floor(visitors / 250)}.${visitors % 250}`;
  }

  function api(cookie?: string): request.Test {
    const test = request(app.getHttpServer())
      .post(PREVIEW)
      .set('Host', APP_HOST)
      .set('Origin', APP)
      .set('X-Forwarded-For', nextIp());
    return cookie ? test.set('Cookie', cookie) : test;
  }

  async function preview(student: Student, body: object = {}): Promise<string> {
    const response = await api(student.access).send(body).expect(201);
    return new URL((response.body as { url: string }).url).pathname;
  }

  function open(url: string, host = SITE_HOST): request.Test {
    return request(app.getHttpServer()).get(url).set('Host', host);
  }

  function file(publicId: string, url = '/'): request.Test {
    return open(url, `${publicId}.projects.localhost:3000`);
  }

  function playerId(html: string): string {
    return /<iframe data-src="http:\/\/([a-z0-9]{16})\.projects\.localhost:3000\/"/.exec(
      html,
    )![1];
  }

  async function createStudent(): Promise<Student> {
    students += 1;
    const email = `preview-${students}@example.org`;
    const access = await signIn(
      app,
      github,
      profile(2000 + students, `preview-${students}`, email),
      nextIp(),
    );
    const { id } = await database.manager.findOneByOrFail(User, { email });
    return { id, access };
  }

  async function store(key: string, content: string): Promise<void> {
    await storage.upload(key, Buffer.from(content), 'application/octet-stream');
  }

  async function addProject(
    portfolioId: number,
    slug: string,
    { published = true, position = 0 } = {},
  ): Promise<string> {
    const publicId = createPublicId();
    const folder = `portfolios/${portfolioId}/projects/${publicId}`;
    const imageKey = `${folder}/image-0a1b2c3d4e5f.webp`;
    const bundleKey = `${folder}/bundle-0a1b2c3d4e5f`;
    await store(imageKey, `${portfolioId} ${slug} image`);
    await store(`${bundleKey}/index.html`, `${portfolioId} ${slug} index`);
    await store(`${bundleKey}/game.js`, `${portfolioId} ${slug} script`);
    await database.manager.insert(Project, {
      publicId,
      portfolioId,
      slug,
      source: 'static',
      name: `Project ${slug}`,
      description: { fr: 'Jeu', en: 'Game' },
      stack: ['TypeScript'],
      contributors: [],
      imageKey,
      bundleKey,
      published,
      featured: true,
      position,
    });
    return publicId;
  }

  async function createDraft(template = 'signature'): Promise<Draft> {
    const student = await createStudent();
    const username = `student-${students}`;
    await request(app.getHttpServer())
      .post('/api/portfolio')
      .set('Host', APP_HOST)
      .set('Origin', APP)
      .set('X-Forwarded-For', nextIp())
      .set('Cookie', student.access)
      .send({ username, template, acceptsTerms: true })
      .expect(201);
    const { id: portfolioId } = await database.manager.findOneByOrFail(
      Portfolio,
      { userId: student.id },
    );
    const avatarKey = `portfolios/${portfolioId}/avatar-0a1b2c3d4e5f.png`;
    await store(avatarKey, `${username} avatar`);
    await database.manager.update(Portfolio, portfolioId, {
      avatarKey,
      headline: { fr: 'Développeuse', en: 'Developer' },
      config: { version: 1, achievements: true },
    });
    const game = await addProject(portfolioId, 'game');
    const hidden = await addProject(portfolioId, 'hidden', {
      published: false,
      position: 1,
    });
    return { ...student, portfolioId, username, game, hidden };
  }

  function changePortfolio(
    { portfolioId }: Draft,
    changes: Pick<Partial<Portfolio>, 'status'>,
  ) {
    return database.manager.update(Portfolio, portfolioId, changes);
  }

  function row({ portfolioId }: Draft) {
    return database.manager.findOneByOrFail(Portfolio, { id: portfolioId });
  }

  function expectPrivate(response: request.Response): void {
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['referrer-policy']).toBe('no-referrer');
    expect(response.headers['x-robots-tag']).toBe('noindex, nofollow');
  }

  async function emptyStorage(): Promise<void> {
    await storage.deleteMany(await storage.listKeys('portfolios/'));
  }

  beforeAll(async () => {
    database = await openTestDatabase();
    storage = await openTestStorage();
    app = await createTestApp({ origins: {}, trustProxyHops: 1 });
    await app.listen(0);
  });

  beforeEach(async () => {
    github = new FakeGithub();
    vi.stubGlobal('fetch', github.fetch);
    await database.manager.deleteAll(User);
    await emptyStorage();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  afterAll(async () => {
    await database.manager.deleteAll(User);
    await emptyStorage();
    await app.close();
    await database.destroy();
  });

  it('requires a session', async () => {
    for (const cookie of [undefined, 'accessToken=forged']) {
      const response = await api(cookie).send({});
      expect(response.status).toBe(401);
      expect(response.headers['cache-control']).toBe('no-store');
    }
  });

  it('gives an address on the site, for 15 minutes', async () => {
    const draft = await createDraft();
    const before = Date.now();
    const response = await api(draft.access).send({});
    expect(response.status).toBe(201);
    expect(response.headers['cache-control']).toBe('no-store');
    const { url, expiresAt } = response.body as Record<string, string>;
    expect(url).toMatch(/^http:\/\/localhost:3000\/_preview\/[\w-]{43}$/);
    const lifetime = Date.parse(expiresAt) - before;
    expect(lifetime).toBeGreaterThanOrEqual(FIFTEEN_MINUTES);
    expect(lifetime).toBeLessThan(FIFTEEN_MINUTES + 5000);
  });

  it('shows the pages, images and projects of a draft, and only there', async () => {
    const draft = await createDraft();
    const base = await preview(draft);
    const publicUrls = [
      `/${draft.username}`,
      `/${draft.username}/projects/game`,
      `/assets/portfolios/${draft.username}/avatar`,
      `/assets/projects/${draft.game}/image`,
    ];
    for (const url of publicUrls) {
      expect((await open(url)).status, url).toBe(404);
    }
    expect((await file(draft.game)).status).toBe(404);

    const page = await open(`${base}/projects/game`);
    expect(page.status).toBe(200);
    expectPrivate(page);
    for (const url of [
      `${base}/assets/avatar`,
      `${base}/assets/projects/${draft.game}/image`,
    ]) {
      const image = await open(url);
      expect(image.status, url).toBe(200);
      expectPrivate(image);
    }

    const temporary = playerId(page.text);
    expect(temporary).not.toBe(draft.game);
    expect(page.text).not.toContain('data-pl-save');
    expect(page.text).not.toContain(`//${draft.game}.`);
    expect(page.headers['content-security-policy']).toContain(
      `frame-src http://${temporary}.projects.localhost:3000; `,
    );
    expect(page.headers['content-security-policy']).toContain(
      `frame-ancestors ${APP}`,
    );
    for (const url of ['/', '/game.js']) {
      const response = await file(temporary, url);
      expect(response.status).toBe(200);
      expect(response.headers['content-security-policy']).toContain(
        `; frame-ancestors ${SITE} ${APP}; sandbox allow-scripts allow-forms allow-modals allow-pointer-lock`,
      );
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.headers['x-robots-tag']).toBe('noindex, nofollow');
      expect(response.headers['referrer-policy']).toBe('no-referrer');
    }
    expect((await file(draft.game)).status).toBe(404);
  });

  it('offers the full page of a draft, with nothing to copy, report or count', async () => {
    const draft = await createDraft();
    const base = await preview(draft);
    expect((await open(`/${draft.username}/projects/game/play`)).status).toBe(
      404,
    );
    const projectPage = await open(`${base}/projects/game`);
    expect(projectPage.text).toContain(
      `<a href="${base}/projects/game/play" data-pl-link>`,
    );
    expect(projectPage.text).not.toContain('data-pl-action="copy"');

    const page = await open(`${base}/projects/game/play`);
    expect(page.status).toBe(200);
    expectPrivate(page);
    const temporary = playerId(page.text);
    expect(temporary).not.toBe(draft.game);
    expect(page.headers['content-security-policy']).toContain(
      `frame-src http://${temporary}.projects.localhost:3000; `,
    );
    expect(page.text).toContain(`href="${base}">`);
    expect(page.text).toContain(
      `<meta property="og:url" content="${SITE}/${draft.username}/projects/game/play">`,
    );
    for (const absent of [
      'data-pl-save',
      'data-pl-action="copy"',
      'pl-report',
      'views.js',
      `//${draft.game}.`,
    ]) {
      expect(page.text).not.toContain(absent);
    }
  });

  it('leaves the policy of published projects unchanged', async () => {
    const draft = await createDraft();
    await changePortfolio(draft, { status: 'published' });
    const published = await file(draft.game);
    expect(published.status).toBe(200);
    expect(published.headers['content-security-policy']).toContain(
      `; frame-ancestors ${SITE}; sandbox `,
    );
    expect(published.headers['cache-control']).toBe('no-cache');
    expect(published.headers['x-robots-tag']).toBe('noindex, nofollow');
  });

  it('keeps every internal link inside the preview, in both languages', async () => {
    const draft = await createDraft();
    const base = await preview(draft);
    const seen = new Set<string>();
    const queue = [base, `${base}?lang=en`, `${base}/achievements`];
    while (queue.length > 0) {
      const url = queue.pop()!;
      if (seen.has(url)) {
        continue;
      }
      seen.add(url);
      const response = await open(url);
      expect(response.status, url).toBe(200);
      if (!response.type.startsWith('text/html')) {
        continue;
      }
      expect(response.text, url).not.toContain(`="/${draft.username}`);
      for (const [, link] of response.text.matchAll(
        /(?:href|src)="(\/[^"#]*)[^"]*"/g,
      )) {
        if (!link.startsWith('/assets/')) {
          expect(link === base || link.startsWith(`${base}`), link).toBe(true);
          queue.push(link.replaceAll('&amp;', '&'));
        }
      }
    }
    for (const page of PAGES.slice(0, -1)) {
      expect(seen).toContain(`${base}${page}`);
      expect(seen).toContain(`${base}${page}?lang=en`);
    }
    for (const image of ['avatar', `projects/${draft.game}/image`]) {
      expect([...seen].join(' ')).toContain(`${base}/assets/${image}?v=`);
    }
  });

  it('renders the same pages as the published portfolio', async () => {
    const draft = await createDraft();
    const base = await preview(draft);
    const urls = PAGES.flatMap((page) => [page, `${page}?lang=en`]);
    const previews = new Map<string, request.Response>();
    for (const url of urls) {
      previews.set(url, await open(`${base}${url}`));
    }
    await changePortfolio(draft, { status: 'published' });

    const normalise = (html: string) =>
      html
        .replace(/nonce="[^"]*"/g, 'nonce=""')
        .replace(/ data-pl-save="[^"]*"/g, '')
        .replace(
          /<button type="button" data-pl-action="copy"[^]*?<span role="status"><\/span>\n\s*/g,
          '',
        )
        .replace(/<meta name="pl-achievements"[^>]*>\n?/g, '')
        .replace(/<a class="pl-report"[^>]*>[^<]*<\/a>\n/g, '')
        .replace(
          /<script type="module" src="\/assets\/platform\/(achievements|achievement-toasts|views)\.js\?v=\w+"><\/script>\n?/g,
          '',
        );
    for (const url of urls) {
      const published = await open(`/${draft.username}${url}`);
      const previewed = previews.get(url)!;
      expect(published.status, url).toBe(200);
      expect(previewed.status, url).toBe(200);
      expect(previewed.text, url).not.toContain('pl-report');
      const policy = (response: request.Response) =>
        response.headers['content-security-policy']
          .replace(/'nonce-[^']*'/, '')
          .replace(/frame-src [^;]*/, '');
      expect(policy(previewed), url).toBe(policy(published));
      let html = previewed.text
        .replaceAll(
          `${base}/assets/avatar`,
          `/assets/portfolios/${draft.username}/avatar`,
        )
        .replaceAll(`${base}/assets/`, '/assets/')
        .replaceAll(base, `/${draft.username}`);
      if (url.startsWith('/projects/game')) {
        html = html.replaceAll(playerId(previewed.text), draft.game);
      }
      expect(normalise(html).trim(), url).toBe(
        normalise(published.text).trim(),
      );
    }
  });

  it('keeps achievements inactive and the token out of the metadata', async () => {
    const draft = await createDraft();
    const base = await preview(draft);
    const token = base.split('/')[2];
    const page = await open(`${base}/achievements`);
    expect(page.status).toBe(200);
    expect(page.text).toContain('achievements.css');
    expect(page.text).not.toContain('<meta name="pl-achievements"');
    expect(page.text).not.toMatch(/achievements\.js|achievement-toasts\.js/);
    for (const url of [
      base,
      `${base}/projects/game`,
      `${base}/projects/game/play`,
    ]) {
      const { text } = await open(url);
      const metadata = text.match(
        /<(?:meta|link rel="(?:canonical|alt))[^>]*>/g,
      )!;
      expect(metadata.join(''), url).toContain(`${SITE}/${draft.username}`);
      expect(metadata.join(''), url).not.toContain(token);
    }
  });

  it('shows the terminal under the username, not under the token', async () => {
    const draft = await createDraft();
    const { text } = await open(await preview(draft));
    expect(text).toContain(`${draft.username}@portfolio`);
    expect(text).not.toMatch(/_preview[\w-]*@portfolio/);
  });

  it('applies a template and settings without saving them', async () => {
    const draft = await createDraft('signature');
    const before = await row(draft);
    const base = await preview(draft, {
      template: 'minimal',
      config: {
        version: 1,
        mode: 'dark',
        colors: { dark: { accent: '#12ab34' } },
        pages: { contact: false },
      },
    });
    const { text } = await open(base);
    expect(text).toContain('--accent:#12ab34');
    expect(text).toContain('/assets/templates/minimal/style.css');
    expect((await open(`${base}/contact`)).status).toBe(404);
    expect((await open(`${base}/achievements`)).status).toBe(404);
    const ignored = await open(`${base}?template=signature`);
    expect(ignored.text).toContain('/assets/templates/minimal/style.css');
    expect(ignored.text).not.toContain('?template=');
    expect(await row(draft)).toEqual(before);
  });

  it.each([
    [{ template: 'unknown' }, 'template'],
    [{ template: 3 }, 'template'],
    [{ config: { version: 2 } }, 'config'],
    [{ config: { version: 1, css: 'body{}' } }, 'config'],
    [{ config: 'dark' }, 'config'],
    [{ config: null }, 'config'],
    [{ status: 'published' }, 'status'],
  ])('refuses %j and creates nothing', async (body, field) => {
    const draft = await createDraft();
    const first = await preview(draft);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await api(draft.access).send(body);
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ field });
      expect(response.body).not.toHaveProperty('url');
    }
    expect((await open(first)).status).toBe(200);
  });

  it('refuses an account without a portfolio or with a suspended one', async () => {
    const student = await createStudent();
    expect((await api(student.access).send({})).status).toBe(404);
    const draft = await createDraft();
    await changePortfolio(draft, { status: 'suspended' });
    const response = await api(draft.access).send({});
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Portfolio not found' });
  });

  it('keeps the headers when a preview cannot be rendered', async () => {
    const draft = await createDraft();
    const base = await preview(draft);
    await database.manager.update(Portfolio, draft.portfolioId, {
      config: { version: 2 },
    });
    const response = await open(base);
    expect(response.status).toBe(500);
    expectPrivate(response);
    expect(response.text).not.toContain(base.split('/')[2]);
  });

  it('keeps a hidden project hidden', async () => {
    const draft = await createDraft();
    const base = await preview(draft);
    for (const url of [
      `${base}/projects/hidden`,
      `${base}/projects/hidden/play`,
      `${base}/assets/projects/${draft.hidden}/image`,
    ]) {
      const response = await open(url);
      expect(response.status, url).toBe(404);
      expectPrivate(response);
    }
    expect((await open(`${base}/projects`)).text).not.toContain(
      'Project hidden',
    );
  });

  it('does not serve the images of another account', async () => {
    const first = await createDraft();
    const second = await createDraft();
    const base = await preview(first);
    const response = await open(`${base}/assets/projects/${second.game}/image`);
    expect(response.status).toBe(404);
    const own = await open(`${base}/assets/avatar`);
    expect(String(own.body)).toBe(`${first.username} avatar`);
  });

  it('answers the same 404 to every address that no longer works', async () => {
    const reference = await open(`/_preview/${'a'.repeat(43)}`);
    expect(reference.status).toBe(404);
    expectPrivate(reference);

    const comparable = ({ headers }: request.Response) => ({
      ...Object.fromEntries(
        Object.entries(headers).filter(
          ([name]) => !name.startsWith('x-ratelimit-'),
        ),
      ),
      date: undefined,
    });
    async function expectGone(base: string, temporary: string, draft: Draft) {
      for (const url of [
        base,
        `${base}/projects/game`,
        `${base}/projects/game/play`,
        `${base}/assets/avatar`,
        `${base}/assets/projects/${draft.game}/image`,
      ]) {
        const response = await open(url);
        expect(response.status, url).toBe(404);
        expect(response.text, url).toBe(reference.text);
        expect(comparable(response), url).toEqual(comparable(reference));
        expect(response.text).not.toContain(base.split('/')[2]);
      }
      const unknown = await file('aaaaaaaaaaaaaaaa');
      const project = await file(temporary);
      expect(project.status).toBe(404);
      expect(project.text).toBe(unknown.text);
      expect(comparable(project)).toEqual(comparable(unknown));
    }

    async function openPreview() {
      const draft = await createDraft();
      const base = await preview(draft);
      const page = await open(`${base}/projects/game`);
      const temporary = playerId(page.text);
      expect((await file(temporary)).status).toBe(200);
      return { draft, base, temporary };
    }

    const expired = await openPreview();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + FIFTEEN_MINUTES);
    await expectGone(expired.base, expired.temporary, expired.draft);
    vi.useRealTimers();

    const suspended = await openPreview();
    await changePortfolio(suspended.draft, { status: 'suspended' });
    await expectGone(suspended.base, suspended.temporary, suspended.draft);
    await changePortfolio(suspended.draft, { status: 'draft' });
    await expectGone(suspended.base, suspended.temporary, suspended.draft);

    const deleted = await openPreview();
    await database.manager.delete(User, deleted.draft.id);
    await expectGone(deleted.base, deleted.temporary, deleted.draft);
  });

  it.each([
    '/_preview',
    '/_preview/short',
    `/_preview/${'a'.repeat(43)}/unknown/page`,
    `/_PREVIEW/${'a'.repeat(43)}`,
    `/_Preview/${'a'.repeat(43)}/Assets/avatar`,
  ])('answers a private 404 to %s', async (url) => {
    const response = await open(url);
    expect(response.status).toBe(404);
    expectPrivate(response);
    expect(response.text).not.toContain('achievements');
  });

  it('accepts nothing but reading', async () => {
    const draft = await createDraft();
    const base = await preview(draft);
    for (const url of [base, `${base}/about`]) {
      const response = await request(app.getHttpServer())
        .post(url)
        .set('Host', SITE_HOST);
      expect(response.status, url).toBe(404);
      expectPrivate(response);
      expect(response.text).not.toContain(base.split('/')[2]);
    }
  });

  it('answers a private 404 to an unknown page of a preview', async () => {
    const draft = await createDraft();
    const base = await preview(draft);
    const reference = await open(`/_preview/${'a'.repeat(43)}`);
    for (const url of [`${base}/unknown`, `${base}/projects/unknown`]) {
      const response = await open(url);
      expect(response.status).toBe(404);
      expectPrivate(response);
      expect(response.text).toBe(reference.text);
    }
    expect(reference.text.match(/<a [^>]*>/g)).toEqual([
      '<a class="link" href="/?lang=fr">',
    ]);
  });

  it('keeps five previews per account', async () => {
    const draft = await createDraft();
    const bases = [];
    for (let count = 0; count < 6; count += 1) {
      bases.push(await preview(draft));
    }
    const statuses = [];
    for (const base of bases) {
      statuses.push((await open(base)).status);
    }
    expect(statuses).toEqual([404, 200, 200, 200, 200, 200]);
  });

  it('never writes the preview address in the database', async () => {
    const draft = await createDraft();
    const before = await row(draft);
    const base = await preview(draft);
    await open(base);
    await open(`${base}/projects/game`);
    expect(await row(draft)).toEqual(before);
  });
});
