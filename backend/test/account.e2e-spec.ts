import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { randomBytes } from 'node:crypto';
import { get } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { setTimeout as delay } from 'node:timers/promises';
import request from 'supertest';
import { type DataSource, IsNull, Not } from 'typeorm';
import { FeedbackMessage } from '../src/feedback/entities/feedback-message.entity.js';
import { DailyView } from '../src/portfolios/entities/daily-view.entity.js';
import { Link } from '../src/portfolios/entities/link.entity.js';
import { PathStep } from '../src/portfolios/entities/path-step.entity.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { Skill } from '../src/portfolios/entities/skill.entity.js';
import { Project } from '../src/projects/entities/project.entity.js';
import { createPublicId } from '../src/projects/public-id.js';
import { Report } from '../src/reports/entities/report.entity.js';
import type { StorageService } from '../src/storage/services/storage.service.js';
import { OauthAccount } from '../src/users/entities/oauth-account.entity.js';
import { User } from '../src/users/entities/user.entity.js';
import { createTestApp } from './support/create-test-app.js';
import { FakeGithub, profile } from './support/fake-github.js';
import { readZip } from './support/read-zip.js';
import { openSession } from './support/sign-in.js';
import { openTestDatabase } from './support/test-database.js';
import { openTestStorage } from './support/test-storage.js';

const APP = 'http://app.localhost:5173';
const APP_HOST = 'app.localhost:5173';
const SITE_HOST = 'localhost:3000';
const EXPORT = '/api/account/export';
const LINK_COPIED_AT = new Date('2026-12-20T10:00:00Z');
const MISMATCH = {
  error: 'Confirmation does not match',
  field: 'confirmation',
};

interface Student {
  id: number;
  email: string;
  login: string;
  access: string;
  refresh: string;
}

interface FilledProject {
  publicId: string;
  imageKey: string | null;
  bundleKey: string | null;
}

interface Filled {
  portfolioId: number;
  username: string;
  avatarKey: string;
  game: FilledProject;
  hidden: FilledProject;
  linked: FilledProject;
}

describe('account export and deletion', () => {
  let app: NestExpressApplication;
  let database: DataSource;
  let storage: StorageService;
  let appStorage: StorageService;
  let github: FakeGithub;
  let students = 0;
  let visitors = 0;

  function nextIp(): string {
    visitors += 1;
    return `10.2.${Math.floor(visitors / 250)}.${visitors % 250}`;
  }

  function api(
    method: 'get' | 'post' | 'delete',
    path: string,
    cookie?: string,
    ip = nextIp(),
  ): request.Test {
    const test = request(app.getHttpServer())
      [method](path)
      .set('Host', APP_HOST)
      .set('Origin', APP)
      .set('X-Forwarded-For', ip);
    return cookie ? test.set('Cookie', cookie) : test;
  }

  function download({ access }: Student): request.Test {
    return api('get', EXPORT, access)
      .buffer(true)
      .parse((response, done) => {
        buffer(response as unknown as Readable).then(
          (body) => done(null, body),
          (error: Error) => done(error, null),
        );
      });
  }

  async function exportOf(student: Student): Promise<Map<string, Buffer>> {
    const response = await download(student).expect(200);
    return readZip(response.body as Buffer);
  }

  function json<T = Record<string, any>>(
    entries: Map<string, Buffer>,
    name: string,
  ): T {
    return JSON.parse(entries.get(name)!.toString()) as T;
  }

  function remove(student: Student, confirmation: unknown): request.Test {
    return api('delete', '/api/account', student.access).send({ confirmation });
  }

  function open(host: string, url: string): request.Test {
    return request(app.getHttpServer()).get(url).set('Host', host);
  }

  function publicUrls({ username, game }: Filled) {
    return [
      [SITE_HOST, `/${username}`],
      [SITE_HOST, `/${username}/projects/game`],
      [SITE_HOST, `/assets/portfolios/${username}/avatar`],
      [SITE_HOST, `/assets/projects/${game.publicId}/image`],
      [`${game.publicId}.projects.localhost:3000`, '/'],
      [`${game.publicId}.projects.localhost:3000`, '/assets/game.js'],
    ] as const;
  }

  async function statusesOf(filled: Filled): Promise<number[]> {
    const responses = [];
    for (const [host, url] of publicUrls(filled)) {
      responses.push(await open(host, url));
    }
    return responses.map(({ status }) => status);
  }

  async function createStudent(): Promise<Student> {
    students += 1;
    const login = `octo-${students}`;
    const email = `account-${students}@example.org`;
    const session = await openSession(
      app,
      github,
      profile(1000 + students, login, email),
      nextIp(),
    );
    const { id } = await database.manager.findOneByOrFail(User, { email });
    return { id, email, login, ...session };
  }

  async function store(key: string, content: string | Buffer): Promise<void> {
    await storage.upload(key, Buffer.from(content), 'application/octet-stream');
  }

  async function addProject(
    portfolioId: number,
    username: string,
    slug: string,
    { bundle = true, published = true, position = 0 } = {},
  ): Promise<FilledProject> {
    const publicId = createPublicId();
    const folder = `portfolios/${portfolioId}/projects/${publicId}`;
    const imageKey = bundle ? `${folder}/image-0a1b2c3d4e5f.webp` : null;
    const bundleKey = bundle ? `${folder}/bundle-0a1b2c3d4e5f` : null;
    if (imageKey) {
      await store(imageKey, `${username} ${slug} image`);
    }
    if (bundleKey) {
      await store(`${bundleKey}/index.html`, `${username} ${slug} index`);
      await store(`${bundleKey}/assets/game.js`, `${username} ${slug} script`);
    }
    await database.manager.insert(Project, {
      publicId,
      portfolioId,
      slug,
      source: bundle ? 'static' : 'link',
      name: `${username} ${slug}`,
      description: { fr: `${username} ${slug} description` },
      stack: ['TypeScript'],
      contributors: [],
      demoUrl: bundle ? null : `https://example.org/${username}`,
      imageKey,
      bundleKey,
      published,
      position,
    });
    return { publicId, imageKey, bundleKey };
  }

  async function fill(student: Student, username: string): Promise<Filled> {
    await api('post', '/api/portfolio', student.access)
      .send({ username, template: 'minimal', acceptsTerms: true })
      .expect(201);
    const { id: portfolioId } = await database.manager.findOneByOrFail(
      Portfolio,
      { userId: student.id },
    );
    const avatarKey = `portfolios/${portfolioId}/avatar-0a1b2c3d4e5f.png`;
    await store(avatarKey, `${username} avatar`);
    await database.manager.update(Portfolio, portfolioId, {
      avatarKey,
      status: 'published',
      bio: { fr: `${username} bio` },
      linkCopiedAt: LINK_COPIED_AT,
    });
    await database.manager.insert(Link, {
      portfolioId,
      kind: 'website',
      label: `${username} site`,
      url: `https://example.org/${username}`,
    });
    await database.manager.insert(PathStep, {
      portfolioId,
      kind: 'education',
      title: { fr: `${username} studies` },
      place: 'Lyon',
      startedOn: '2025-09-01',
      stack: [],
    });
    await database.manager.insert(Skill, {
      portfolioId,
      category: 'Languages',
      name: `${username} skill`,
    });
    const game = await addProject(portfolioId, username, 'game');
    const hidden = await addProject(portfolioId, username, 'hidden', {
      published: false,
      position: 1,
    });
    const linked = await addProject(portfolioId, username, 'linked', {
      bundle: false,
      position: 2,
    });
    await database.manager.insert(DailyView, {
      portfolioId,
      day: '2026-12-01',
      views: 3,
    });
    const { id: projectId } = await database.manager.findOneByOrFail(Project, {
      publicId: game.publicId,
    });
    await database.manager.insert(Report, {
      portfolioId,
      portfolioUsername: username,
      projectId,
      projectSlug: 'game',
      projectTitle: `${username} game`,
      reason: 'other',
      message: 'reported by a visitor',
      reporterEmail: 'visitor@example.org',
    });
    return { portfolioId, username, avatarKey, game, hidden, linked };
  }

  async function addFeedback(
    { id }: Student,
    message: string,
    day: number,
    resolvedAt: Date | null = null,
  ): Promise<void> {
    await database.manager.insert(FeedbackMessage, {
      userId: id,
      page: '/projects',
      message,
      createdAt: new Date(Date.UTC(2026, 11, day)),
      resolvedAt,
    });
  }

  async function countRows(student: Student, filled: Filled) {
    const { manager } = database;
    const where = { portfolioId: filled.portfolioId };
    return {
      users: await manager.countBy(User, { id: student.id }),
      oauthAccounts: await manager.countBy(OauthAccount, {
        userId: student.id,
      }),
      portfolios: await manager.countBy(Portfolio, { userId: student.id }),
      links: await manager.countBy(Link, where),
      pathSteps: await manager.countBy(PathStep, where),
      skills: await manager.countBy(Skill, where),
      projects: await manager.countBy(Project, where),
      dailyViews: await manager.countBy(DailyView, where),
      reports: await manager.countBy(Report, {
        portfolioUsername: filled.username,
      }),
    };
  }

  const FULL_ROWS = {
    users: 1,
    oauthAccounts: 1,
    portfolios: 1,
    links: 1,
    pathSteps: 1,
    skills: 1,
    projects: 3,
    dailyViews: 1,
    reports: 1,
  };

  function keysOf({ portfolioId }: Filled): Promise<string[]> {
    return storage.listKeys(`portfolios/${portfolioId}/`);
  }

  async function emptyStorage(): Promise<void> {
    await storage.deleteMany(await storage.listKeys('portfolios/'));
  }

  beforeAll(async () => {
    database = await openTestDatabase();
    storage = await openTestStorage();
    app = await createTestApp({ origins: {}, trustProxyHops: 1 });
    appStorage = app.get<StorageService>('StorageService');
    await app.listen(0);
  });

  beforeEach(async () => {
    github = new FakeGithub();
    vi.stubGlobal('fetch', github.fetch);
    await database.manager.deleteAll(User);
    await database.manager.deleteAll(Report);
    await emptyStorage();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await database.manager.deleteAll(User);
    await database.manager.deleteAll(Report);
    await emptyStorage();
    await app.close();
    await database.destroy();
  });

  it.each([
    ['get', EXPORT],
    ['delete', '/api/account'],
  ] as const)('requires a session on %s %s', async (method, path) => {
    for (const cookie of [undefined, 'accessToken=forged']) {
      const response = await api(method, path, cookie).send(
        method === 'delete' ? { confirmation: 'ada' } : undefined,
      );
      expect(response.status).toBe(401);
      expect(response.headers['cache-control']).toBe('no-store');
    }
  });

  describe('export', () => {
    it('is valid without a portfolio', async () => {
      const student = await createStudent();
      const response = await download(student);
      expect(response.status).toBe(200);
      expect(response.headers).toMatchObject({
        'content-type': 'application/zip',
        'cache-control': 'no-store',
        'transfer-encoding': 'chunked',
      });
      expect(response.headers['content-disposition']).toMatch(
        /^attachment; filename="export-\d{4}-\d{2}-\d{2}\.zip"$/,
      );
      expect(response.headers['content-length']).toBeUndefined();
      const entries = await readZip(response.body as Buffer);
      expect([...entries.keys()]).toEqual(['data.json']);
      expect(json(entries, 'data.json')).toMatchObject({
        account: {
          email: student.email,
          plan: 'free',
          role: 'user',
          termsAcceptedAt: null,
          signInMethods: [{ provider: 'github', login: student.login }],
        },
        portfolio: null,
        feedback: [],
      });
    });

    it('holds its own feedback messages, without a portfolio too', async () => {
      const student = await createStudent();
      const other = await createStudent();
      const handled = new Date('2026-12-05T00:00:00Z');
      await addFeedback(student, 'second message', 3);
      await addFeedback(student, 'first message', 2, handled);
      await addFeedback(other, 'message of somebody else', 1);
      const messages = [
        {
          page: '/projects',
          message: 'first message',
          browser: null,
          system: null,
          createdAt: '2026-12-02T00:00:00.000Z',
          resolvedAt: handled.toISOString(),
        },
        {
          page: '/projects',
          message: 'second message',
          browser: null,
          system: null,
          createdAt: '2026-12-03T00:00:00.000Z',
          resolvedAt: null,
        },
      ];
      expect(json(await exportOf(student), 'data.json').feedback).toStrictEqual(
        messages,
      );

      await fill(student, 'ada');
      expect(json(await exportOf(student), 'data.json').feedback).toStrictEqual(
        messages,
      );
    });

    it('holds the data, the images and the playable projects', async () => {
      const student = await createStudent();
      const { game, hidden, linked } = await fill(student, 'ada');
      const entries = await exportOf(student);
      expect([...entries.keys()].sort()).toEqual(
        [
          'data.json',
          'images/avatar.png',
          `images/projects/${game.publicId}.webp`,
          `images/projects/${hidden.publicId}.webp`,
          `projects/${game.publicId}/assets/game.js`,
          `projects/${game.publicId}/index.html`,
          `projects/${hidden.publicId}/assets/game.js`,
          `projects/${hidden.publicId}/index.html`,
        ].sort(),
      );
      expect([...entries.keys()][0]).toBe('data.json');
      expect(entries.get('images/avatar.png')!.toString()).toBe('ada avatar');
      expect(
        entries.get(`projects/${hidden.publicId}/assets/game.js`)!.toString(),
      ).toBe('ada hidden script');
      const { termsAcceptedAt } = await database.manager.findOneByOrFail(User, {
        id: student.id,
      });
      expect(json(entries, 'data.json')).toMatchObject({
        account: { termsAcceptedAt: termsAcceptedAt!.toISOString() },
      });
      expect(json(entries, 'data.json').portfolio).toMatchObject({
        username: 'ada',
        status: 'published',
        template: 'minimal',
        bio: { fr: 'ada bio' },
        linkCopiedAt: LINK_COPIED_AT.toISOString(),
        avatar: 'images/avatar.png',
        links: [{ label: 'ada site' }],
        pathSteps: [{ title: { fr: 'ada studies' }, startedOn: '2025-09-01' }],
        skills: [{ name: 'ada skill' }],
        projects: [
          {
            slug: 'game',
            published: true,
            image: `images/projects/${game.publicId}.webp`,
            files: `projects/${game.publicId}/`,
          },
          { slug: 'hidden', published: false },
          { publicId: linked.publicId, image: null, files: null },
        ],
      });
    });

    it('holds no storage key and nothing of another account', async () => {
      const student = await createStudent();
      const other = await createStudent();
      await fill(student, 'ada');
      const foreign = await fill(other, 'grace');
      const entries = await exportOf(student);
      const everything = [...entries]
        .map(([name, content]) => `${name}\n${content.toString()}`)
        .join('\n');
      for (const secret of [
        'portfolios/',
        'bundle-',
        'image-',
        'avatar-',
        '0a1b2c3d4e5f',
        'reported by a visitor',
        'visitor@example.org',
        'grace',
        other.email,
        other.login,
        foreign.game.publicId,
        foreign.hidden.publicId,
      ]) {
        expect(everything).not.toContain(secret);
      }
    });

    it('reports the files missing from the storage', async () => {
      const student = await createStudent();
      const { game, hidden } = await fill(student, 'ada');
      await storage.deleteMany([
        game.imageKey!,
        ...(await storage.listKeys(`${hidden.bundleKey}/`)),
      ]);
      const entries = await exportOf(student);
      expect(json(entries, 'missing-files.json')).toEqual([
        `projects/${hidden.publicId}/`,
        `images/projects/${game.publicId}.webp`,
      ]);
      expect([...entries.keys()].at(-1)).toBe('missing-files.json');
      expect(entries.has(`projects/${game.publicId}/index.html`)).toBe(true);
      expect(entries.has(`images/projects/${game.publicId}.webp`)).toBe(false);
    });

    it('runs one at a time for an account', async () => {
      const student = await createStudent();
      const other = await createStudent();
      await fill(student, 'ada');
      const openStream = appStorage.openStream.bind(appStorage);
      const gate = Promise.withResolvers<void>();
      const reached = Promise.withResolvers<void>();
      vi.spyOn(appStorage, 'openStream').mockImplementationOnce(async (key) => {
        reached.resolve();
        await gate.promise;
        return openStream(key);
      });
      const first = download(student).then((response) => response);
      await reached.promise;
      const second = await api('get', EXPORT, student.access);
      expect(second.status).toBe(409);
      expect(second.body).toEqual({
        error: 'An export is already in progress',
      });
      await download(other).expect(200);
      gate.resolve();
      expect((await first).status).toBe(200);
      await download(student).expect(200);
    });

    it('lets the account export again after a download is cut', async () => {
      const student = await createStudent();
      const { game } = await fill(student, 'ada');
      await store(
        `${game.bundleKey}/assets/large.bin`,
        randomBytes(20 * 1024 * 1024),
      );
      const log = vi.spyOn(Logger.prototype, 'error');
      const { port } = app.getHttpServer().address() as AddressInfo;
      await new Promise<void>((resolve, reject) => {
        const cut = get(
          {
            port,
            path: EXPORT,
            headers: { host: APP_HOST, cookie: student.access },
          },
          (response) => {
            response.once('data', () => {
              cut.destroy();
              resolve();
            });
          },
        );
        cut.on('error', reject);
      });
      let status = 409;
      for (let attempt = 0; status === 409 && attempt < 100; attempt += 1) {
        await delay(50);
        status = (await download(student)).status;
      }
      expect(status).toBe(200);
      expect(log).not.toHaveBeenCalled();
    });

    it('fails visibly when the storage stops answering', async () => {
      const student = await createStudent();
      await fill(student, 'ada');
      const log = vi.spyOn(Logger.prototype, 'error').mockReturnValue();
      vi.spyOn(appStorage, 'openStream').mockRejectedValueOnce(
        Object.assign(new Error('ada'), { code: 'ECONNRESET' }),
      );
      await expect(
        download(student).then((response) => response),
      ).rejects.toThrow();
      expect(log.mock.calls).toEqual([['Export interrupted: ECONNRESET']]);
      await download(student).expect(200);
    });
  });

  describe('deletion', () => {
    async function expectUntouched(student: Student, filled: Filled) {
      expect(await countRows(student, filled)).toEqual(FULL_ROWS);
      expect(await keysOf(filled)).toHaveLength(7);
      await api('get', '/api/auth/me', student.access).expect(200);
    }

    it('refuses anything but the exact username', async () => {
      const student = await createStudent();
      const filled = await fill(student, 'ada');
      for (const confirmation of ['grace', 'Ada', 'ada ', student.email]) {
        const response = await remove(student, confirmation);
        expect(response.status).toBe(400);
        expect(response.body).toEqual(MISMATCH);
        expect(response.headers['set-cookie']).toBeUndefined();
      }
      await expectUntouched(student, filled);
    });

    it.each([
      [{}, 'confirmation'],
      [{ confirmation: '' }, 'confirmation'],
      [{ confirmation: 1 }, 'confirmation'],
      [{ confirmation: 'a'.repeat(255) }, 'confirmation'],
      [{ confirmation: 'ada', userId: 1 }, 'userId'],
    ])('refuses the body %j', async (body, field) => {
      const student = await createStudent();
      const filled = await fill(student, 'ada');
      const response = await api('delete', '/api/account', student.access).send(
        body,
      );
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ field });
      await expectUntouched(student, filled);
    });

    it.each([undefined, 'http://evil.example.org'])(
      'refuses the Origin %s',
      async (origin) => {
        const student = await createStudent();
        const filled = await fill(student, 'ada');
        const test = request(app.getHttpServer())
          .delete('/api/account')
          .set('Host', APP_HOST)
          .set('X-Forwarded-For', nextIp())
          .set('Cookie', student.access);
        const response = await (
          origin ? test.set('Origin', origin) : test
        ).send({ confirmation: 'ada' });
        expect(response.status).toBe(403);
        await expectUntouched(student, filled);
      },
    );

    it('takes the exact e-mail of an account without a portfolio', async () => {
      const student = await createStudent();
      await remove(student, student.email.toUpperCase()).expect(400);
      await remove(student, student.email).expect(204);
      expect(await database.manager.countBy(User, { id: student.id })).toBe(0);
      await api('get', '/api/auth/me', student.access).expect(401);
    });

    it('erases the rows, the session, the pages and the files', async () => {
      const student = await createStudent();
      const other = await createStudent();
      const filled = await fill(student, 'ada');
      const kept = await fill(other, 'grace');
      const neighbour = `portfolios/${filled.portfolioId}0/avatar.png`;
      await store(neighbour, 'neighbour');
      expect(await statusesOf(filled)).toEqual([200, 200, 200, 200, 200, 200]);
      const linkCopies = () =>
        database.manager.countBy(Portfolio, { linkCopiedAt: Not(IsNull()) });
      expect(await linkCopies()).toBe(2);

      const response = await remove(student, 'ada');

      expect(response.status).toBe(204);
      expect(response.headers['cache-control']).toBe('no-store');
      const cookies = response.headers['set-cookie'] as unknown as string[];
      expect(cookies).toHaveLength(2);
      for (const name of ['accessToken', 'refreshToken']) {
        expect(cookies).toContainEqual(
          expect.stringMatching(
            new RegExp(`^${name}=;.*Expires=Thu, 01 Jan 1970`),
          ),
        );
      }
      expect(await countRows(student, filled)).toEqual({
        ...Object.fromEntries(
          Object.keys(FULL_ROWS).map((table) => [table, 0]),
        ),
        reports: 1,
      });
      expect(
        await database.manager.findOneByOrFail(Report, {
          portfolioUsername: 'ada',
        }),
      ).toMatchObject({
        portfolioId: null,
        projectId: null,
        projectSlug: 'game',
        projectTitle: 'ada game',
      });
      await api('get', '/api/auth/me', student.access).expect(401);
      await api('get', EXPORT, student.access).expect(401);
      await remove(student, 'ada').expect(401);
      await api('post', '/api/auth/refresh', student.refresh).expect(401);
      expect(await statusesOf(filled)).toEqual([404, 404, 404, 404, 404, 404]);
      expect(await keysOf(filled)).toEqual([]);

      expect(await linkCopies()).toBe(1);
      expect(await countRows(other, kept)).toEqual(FULL_ROWS);
      expect(await keysOf(kept)).toHaveLength(7);
      expect(await storage.listKeys(neighbour)).toEqual([neighbour]);
      expect(await statusesOf(kept)).toEqual([200, 200, 200, 200, 200, 200]);
    });

    it('erases the feedback messages with the account', async () => {
      const student = await createStudent();
      const other = await createStudent();
      await addFeedback(student, 'mine', 1);
      await addFeedback(other, 'theirs', 1);

      await remove(student, student.email).expect(204);

      expect(await database.manager.find(FeedbackMessage)).toEqual([
        expect.objectContaining({ userId: other.id, message: 'theirs' }),
      ]);
    });

    it.each(['listKeys', 'deleteMany'] as const)(
      'deletes the account even when %s fails',
      async (method) => {
        const student = await createStudent();
        const filled = await fill(student, 'ada');
        const log = vi.spyOn(Logger.prototype, 'error').mockReturnValue();
        vi.spyOn(appStorage, method).mockRejectedValueOnce(
          Object.assign(new Error(`${student.email} ${filled.avatarKey}`), {
            code: 'ECONNREFUSED',
          }),
        );
        await remove(student, 'ada').expect(204);
        expect(await database.manager.countBy(User, { id: student.id })).toBe(
          0,
        );
        expect(log.mock.calls).toEqual([
          ['Files of a deleted account not removed: ECONNREFUSED'],
        ]);
        expect(await keysOf(filled)).toHaveLength(7);
      },
    );

    it('shows nothing old to the next owner of the username', async () => {
      const student = await createStudent();
      const filled = await fill(student, 'ada');
      vi.spyOn(Logger.prototype, 'error').mockReturnValue();
      vi.spyOn(appStorage, 'deleteMany').mockRejectedValueOnce(new Error());
      await remove(student, 'ada').expect(204);

      const next = await createStudent();
      await api('post', '/api/portfolio', next.access)
        .send({ username: 'ada', template: 'minimal', acceptsTerms: true })
        .expect(201);
      await database.manager.update(
        Portfolio,
        { userId: next.id },
        { status: 'published' },
      );
      const page = await open(SITE_HOST, '/ada').expect(200);
      expect(page.text).not.toMatch(/ada (bio|studies|skill|site|game)/);
      expect(await statusesOf(filled)).toEqual([200, 404, 404, 404, 404, 404]);
      const entries = await exportOf(next);
      expect([...entries.keys()]).toEqual(['data.json']);
      expect(json(entries, 'data.json').portfolio).toMatchObject({
        avatar: null,
        bio: null,
        links: [],
        projects: [],
      });
    });
  });
});
