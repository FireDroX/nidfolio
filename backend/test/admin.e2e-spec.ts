import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { TypeOrmMilestoneRepository } from '../src/admin/persistence/typeorm.milestone.repository.js';
import { FeedbackMessage } from '../src/feedback/entities/feedback-message.entity.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { Project } from '../src/projects/entities/project.entity.js';
import { createPublicId } from '../src/projects/public-id.js';
import { Report } from '../src/reports/entities/report.entity.js';
import { ReportPurgeService } from '../src/reports/services/report-purge.service.js';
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
const REPORTS = '/api/admin/reports';
const MILESTONES = '/api/admin/milestones';
const AI_USAGE = '/api/admin/ai-usage';
const FEEDBACK = '/api/admin/feedback';
const UNKNOWN = '/api/nothing';
const DAY = 24 * 60 * 60 * 1000;
const BACKEND_ROOT = path.resolve(import.meta.dirname, '..');

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete' | 'options';

interface Student {
  id: number;
  email: string;
  githubId: number;
  access: string;
}

interface Site extends Student {
  portfolioId: number;
  username: string;
  game: string;
  projectId: number;
}

interface ReportItem {
  id: number;
  status: string;
  createdAt: string;
  resolvedAt: string | null;
  portfolio: Record<string, unknown>;
  project: Record<string, unknown> | null;
  targetReports: number | null;
}

interface FeedbackItem {
  id: number;
  status: string;
  resolvedAt: string | null;
}

interface FeedbackList {
  items: FeedbackItem[];
  total: number;
  page: number;
  pageSize: number;
}

interface ReportList {
  items: ReportItem[];
  total: number;
  page: number;
  pageSize: number;
}

describe('administration', () => {
  let app: NestExpressApplication;
  let database: DataSource;
  let storage: StorageService;
  let github: FakeGithub;
  let students = 0;
  let visitors = 0;

  function nextIp(): string {
    visitors += 1;
    return `10.54.${Math.floor(visitors / 250)}.${visitors % 250}`;
  }

  function api(method: Method, url: string, cookie?: string): request.Test {
    const test = request(app.getHttpServer())
      [method](url)
      .set('Host', APP_HOST)
      .set('Origin', APP)
      .set('X-Forwarded-For', nextIp());
    return cookie ? test.set('Cookie', cookie) : test;
  }

  function open(url: string, host = SITE_HOST): request.Test {
    return request(app.getHttpServer()).get(url).set('Host', host);
  }

  function fileHost(publicId: string): string {
    return `${publicId}.projects.localhost:3000`;
  }

  function suspension(portfolioId: number | string): string {
    return `/api/admin/portfolios/${portfolioId}/suspension`;
  }

  async function createStudent(): Promise<Student> {
    students += 1;
    const githubId = 5400 + students;
    const email = `admin-spec-${students}@example.org`;
    const access = await signIn(
      app,
      github,
      profile(githubId, `admin-spec-${students}`, email),
      nextIp(),
    );
    const { id } = await database.manager.findOneByOrFail(User, { email });
    return { id, email, githubId, access };
  }

  async function createAdmin(): Promise<Student> {
    const student = await createStudent();
    await database.manager.update(User, student.id, { role: 'admin' });
    return student;
  }

  async function store(key: string, content: string): Promise<void> {
    await storage.upload(key, Buffer.from(content), 'application/octet-stream');
  }

  async function createSite(student?: Student): Promise<Site> {
    const owner = student ?? (await createStudent());
    const username = `moderated-${owner.githubId}`;
    await api('post', '/api/portfolio', owner.access)
      .send({ username, template: 'signature', acceptsTerms: true })
      .expect(201);
    const { id: portfolioId } = await database.manager.findOneByOrFail(
      Portfolio,
      { userId: owner.id },
    );
    const avatarKey = `portfolios/${portfolioId}/avatar-0a1b2c3d4e5f.png`;
    await store(avatarKey, `${username} avatar`);
    await database.manager.update(Portfolio, portfolioId, { avatarKey });
    const game = createPublicId();
    const folder = `portfolios/${portfolioId}/projects/${game}`;
    const imageKey = `${folder}/image-0a1b2c3d4e5f.webp`;
    const bundleKey = `${folder}/bundle-0a1b2c3d4e5f`;
    await store(imageKey, `${username} image`);
    await store(`${bundleKey}/index.html`, `${username} index`);
    await store(`${bundleKey}/game.js`, `${username} script`);
    await database.manager.insert(Project, {
      publicId: game,
      portfolioId,
      slug: 'game',
      source: 'static',
      name: `${username} game`,
      description: { fr: 'Jeu' },
      stack: [],
      contributors: [],
      imageKey,
      bundleKey,
      published: true,
      featured: true,
      position: 0,
    });
    const { id: projectId } = await database.manager.findOneByOrFail(Project, {
      publicId: game,
    });
    await api('put', '/api/portfolio/publication', owner.access).expect(200);
    return { ...owner, portfolioId, username, game, projectId };
  }

  function row({ portfolioId }: Site): Promise<Portfolio> {
    return database.manager.findOneByOrFail(Portfolio, { id: portfolioId });
  }

  async function addReport(
    values: Partial<Omit<Report, 'portfolio' | 'project'>> = {},
  ): Promise<number> {
    const { identifiers } = await database.manager.insert(Report, {
      portfolioUsername: 'someone',
      reason: 'phishing',
      message: 'Looks wrong',
      ...values,
    });
    return (identifiers[0] as { id: number }).id;
  }

  function reportOf(site: Site): Promise<number> {
    return addReport({
      portfolioId: site.portfolioId,
      portfolioUsername: site.username,
      projectId: site.projectId,
      projectSlug: 'game',
      projectTitle: `${site.username} game`,
    });
  }

  async function addFeedback(
    userId: number,
    values: Partial<Omit<FeedbackMessage, 'user'>> = {},
  ): Promise<number> {
    const { identifiers } = await database.manager.insert(FeedbackMessage, {
      userId,
      page: '/projects',
      message: 'Stuck here',
      ...values,
    });
    return (identifiers[0] as { id: number }).id;
  }

  async function list(admin: Student, query = ''): Promise<ReportList> {
    const response = await api('get', `${REPORTS}${query}`, admin.access);
    expect(response.status).toBe(200);
    return response.body as ReportList;
  }

  function resolve(
    admin: Student,
    id: number | string,
    outcome: string,
  ): request.Test {
    return api('post', `${REPORTS}/${id}/resolve`, admin.access).send({
      outcome,
    });
  }

  async function emptyContent(): Promise<void> {
    await database.manager.deleteAll(Report);
    await database.manager.deleteAll(User);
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
    await emptyContent();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await emptyContent();
    await app.close();
    await database.destroy();
  });

  describe('access', () => {
    function routes(portfolioId: number, reportId: number, feedbackId: number) {
      return [
        ['get', REPORTS],
        ['get', `${REPORTS}?status=open&page=1`],
        ['get', `${REPORTS}?page=zero`],
        ['post', `${REPORTS}/${reportId}/resolve`, { outcome: 'actioned' }],
        ['post', `${REPORTS}/abc/resolve`, {}],
        ['put', suspension(portfolioId), { reason: 'Phishing' }],
        ['put', suspension('abc'), {}],
        ['delete', suspension(portfolioId)],
        ['options', REPORTS],
        ['get', MILESTONES],
        ['get', AI_USAGE],
        ['get', FEEDBACK],
        ['get', `${FEEDBACK}?status=open&page=1`],
        ['get', `${FEEDBACK}?page=zero`],
        ['post', `${FEEDBACK}/${feedbackId}/resolve`],
        ['post', `${FEEDBACK}/abc/resolve`],
        ['options', FEEDBACK],
      ] as [Method, string, object?][];
    }

    it('answers as an unknown route without a session or the role', async () => {
      const site = await createSite();
      const reportId = await reportOf(site);
      const student = await createStudent();
      const feedbackId = await addFeedback(student.id);
      for (const [method, url, body] of routes(
        site.portfolioId,
        reportId,
        feedbackId,
      )) {
        for (const cookie of [
          undefined,
          'accessToken=forged',
          student.access,
        ]) {
          const unknown = await api(method, UNKNOWN, cookie).send(body);
          const response = await api(method, url, cookie).send(body);
          const label = `${method} ${url} ${cookie}`;
          expect(unknown.status, label).toBe(404);
          expect(response.status, label).toBe(404);
          expect(response.body, label).toEqual(
            JSON.parse(JSON.stringify(unknown.body).replace(UNKNOWN, url)),
          );
        }
      }
      expect(await row(site)).toMatchObject({
        status: 'published',
        suspensionReason: null,
      });
      expect(
        await database.manager.findOneByOrFail(Report, { id: reportId }),
      ).toMatchObject({ status: 'open', resolvedAt: null });
      expect(
        await database.manager.findOneByOrFail(FeedbackMessage, {
          id: feedbackId,
        }),
      ).toMatchObject({ resolvedAt: null });
    });

    it('reads the role again at every request', async () => {
      const student = await createStudent();
      await api('get', REPORTS, student.access).expect(404);
      await database.manager.update(User, student.id, { role: 'admin' });
      const granted = await api('get', REPORTS, student.access);
      expect(granted.status).toBe(200);
      expect(granted.headers['cache-control']).toBe('no-store');
      await database.manager.update(User, student.id, { role: 'user' });
      await api('get', REPORTS, student.access).expect(404);
    });

    it('refuses a write without the origin of the application first', async () => {
      const admin = await createAdmin();
      const site = await createSite();
      for (const cookie of [undefined, admin.access]) {
        const test = request(app.getHttpServer())
          .put(suspension(site.portfolioId))
          .set('Host', APP_HOST)
          .set('X-Forwarded-For', nextIp());
        await (cookie ? test.set('Cookie', cookie) : test)
          .send({ reason: 'Phishing' })
          .expect(403);
      }
      expect((await row(site)).status).toBe('published');
    });
  });

  describe('suspension', () => {
    function suspend(
      admin: Student,
      site: Site,
      reason = 'Phishing',
    ): request.Test {
      return api('put', suspension(site.portfolioId), admin.access).send({
        reason,
      });
    }

    function lift(admin: Student, site: Site): request.Test {
      return api('delete', suspension(site.portfolioId), admin.access);
    }

    async function openPreview(site: Site) {
      const created = await api(
        'post',
        '/api/portfolio/preview',
        site.access,
      ).expect(201);
      const base = new URL((created.body as { url: string }).url).pathname;
      const page = await open(`${base}/projects/game`).expect(200);
      const temporary =
        /<iframe data-src="http:\/\/([a-z0-9]{16})\.projects\.localhost:3000\/"/.exec(
          page.text,
        )![1];
      return { base, temporary };
    }

    async function addresses(site: Site): Promise<[string, string][]> {
      const { base, temporary } = await openPreview(site);
      const page = await open(`/${site.username}/projects/game`).expect(200);
      const shared = /<meta property="og:image" content="([^"]+)"/.exec(
        page.text,
      )![1];
      expect(shared.startsWith(`${SITE}/assets/`)).toBe(true);
      expect(shared).toContain(
        `/portfolios/${site.username}/projects/game/share.jpg?`,
      );
      return [
        [`/${site.username}`, SITE_HOST],
        [`/${site.username}/projects/game`, SITE_HOST],
        [`/assets/portfolios/${site.username}/avatar`, SITE_HOST],
        [`/assets/projects/${site.game}/image`, SITE_HOST],
        [shared.slice(SITE.length).replaceAll('&amp;', '&'), SITE_HOST],
        [base, SITE_HOST],
        [`${base}/projects/game`, SITE_HOST],
        [`${base}/assets/avatar`, SITE_HOST],
        [`${base}/assets/projects/${site.game}/image`, SITE_HOST],
        ['/', fileHost(site.game)],
        ['/game.js', fileHost(site.game)],
        ['/', fileHost(temporary)],
        ['/game.js', fileHost(temporary)],
      ];
    }

    it('cuts pages, images, previews and projects at the next request', async () => {
      const admin = await createAdmin();
      const site = await createSite();
      const urls = await addresses(site);
      const tags: string[] = [];
      for (const [url, host] of urls) {
        const response = await open(url, host);
        expect(response.status, `${host}${url}`).toBe(200);
        tags.push(response.headers.etag);
      }
      for (const [index, [url, host]] of urls.entries()) {
        if (url.includes('/assets/') || host !== SITE_HOST) {
          const cached = await open(url, host).set(
            'If-None-Match',
            tags[index],
          );
          expect(cached.status, `${host}${url}`).toBe(304);
        }
      }

      const response = await suspend(admin, site);

      expect(response.status).toBe(200);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.body).toEqual({
        id: site.portfolioId,
        username: site.username,
        status: 'suspended',
        suspensionReason: 'Phishing',
      });
      for (const [index, [url, host]] of urls.entries()) {
        expect((await open(url, host)).status, `${host}${url}`).toBe(404);
        const cached = await open(url, host).set('If-None-Match', tags[index]);
        expect(cached.status, `${host}${url}`).toBe(404);
      }
    });

    it('leaves the owner signed in, informed and able to leave', async () => {
      const admin = await createAdmin();
      const site = await createSite();
      await suspend(admin, site, 'Impersonation').expect(200);
      const access = await signIn(
        app,
        github,
        profile(site.githubId, 'owner', site.email),
        nextIp(),
      );

      const own = await api('get', '/api/portfolio', access).expect(200);
      expect(own.body).toMatchObject({
        status: 'suspended',
        suspensionReason: 'Impersonation',
      });
      await api('get', '/api/account/export', access).expect(200);
      await api('put', '/api/portfolio/publication', access).expect(403);
      await api('delete', '/api/portfolio/publication', access).expect(403);
      await api('post', '/api/portfolio/preview', access).expect(404);
      for (const [url, body] of [
        ['/api/portfolio/appearance', { suspensionReason: null }],
        ['/api/portfolio/profile', { suspensionReason: null }],
        ['/api/portfolio/profile', { status: 'published' }],
      ] as const) {
        await api('patch', url, access).send(body).expect(400);
      }
      expect(await row(site)).toMatchObject({
        status: 'suspended',
        suspensionReason: 'Impersonation',
      });
      await api('delete', '/api/account', access)
        .send({ confirmation: site.username })
        .expect(204);
    });

    it('lifts back to a draft that the owner publishes again', async () => {
      const admin = await createAdmin();
      const site = await createSite();
      const { firstPublishedAt } = await row(site);
      const { base, temporary } = await openPreview(site);
      await suspend(admin, site).expect(200);

      const lifted = await lift(admin, site);

      const expected = {
        id: site.portfolioId,
        username: site.username,
        status: 'draft',
        suspensionReason: null,
      };
      expect(lifted.status).toBe(200);
      expect(lifted.body).toEqual(expected);
      expect((await open(`/${site.username}`)).status).toBe(404);
      expect((await open(base)).status).toBe(404);
      expect((await open('/', fileHost(temporary))).status).toBe(404);
      expect((await lift(admin, site).expect(200)).body).toEqual(expected);
      const own = await api('get', '/api/portfolio', site.access).expect(200);
      expect(own.body).toMatchObject({
        status: 'draft',
        suspensionReason: null,
      });

      await api('put', '/api/portfolio/publication', site.access).expect(200);
      expect((await open(`/${site.username}`)).status).toBe(200);
      expect((await row(site)).firstPublishedAt).toEqual(firstPublishedAt);
      const again = await lift(admin, site).expect(200);
      expect(again.body).toMatchObject({ status: 'published' });
      expect((await row(site)).status).toBe('published');
    });

    it('never invents the date of a first publication', async () => {
      const admin = await createAdmin();
      const site = await createSite();
      await database.manager.update(Portfolio, site.portfolioId, {
        firstPublishedAt: null,
      });
      await suspend(admin, site).expect(200);
      await lift(admin, site).expect(200);
      await api('put', '/api/portfolio/publication', site.access).expect(200);
      expect((await row(site)).firstPublishedAt).toBeNull();
    });

    it('journals the administrator, the date and the reason, without e-mail', async () => {
      const admin = await createAdmin();
      const site = await createSite();
      const log = vi.spyOn(Logger.prototype, 'log').mockReturnValue();
      const lines = () =>
        log.mock.calls
          .map(([line]) => String(line))
          .filter((line) => line.startsWith('Portfolio suspen'));

      await suspend(admin, site, '  Phishing\nsecond line  ').expect(200);
      await suspend(admin, site, 'Phishing\nsecond line').expect(200);
      await lift(admin, site).expect(200);
      await lift(admin, site).expect(200);

      const who = `administrator ${admin.id}, portfolio ${site.portfolioId}`;
      const reason = String.raw`reason "Phishing\nsecond line"`;
      expect(lines()).toEqual([
        expect.stringMatching(/^Portfolio suspended: /),
        expect.stringMatching(/^Portfolio suspension lifted: /),
      ]);
      for (const line of lines()) {
        expect(line).toContain(who);
        expect(line).toContain(reason);
        expect(line).toMatch(/date \d{4}-\d{2}-\d{2}T[\d:.]+Z/);
        expect(line).not.toContain('@');
        expect(line).not.toContain('\n');
      }
    });

    it('refuses the portfolio of the administrator', async () => {
      const admin = await createAdmin();
      const site = await createSite(admin);
      const response = await suspend(admin, site);
      expect(response.status).toBe(403);
      expect(response.body).toEqual({
        error: 'You cannot suspend your own portfolio',
      });
      expect(await row(site)).toMatchObject({
        status: 'published',
        suspensionReason: null,
      });
      expect((await open(`/${site.username}`)).status).toBe(200);
    });

    it.each([
      [{}, 'reason'],
      [{ reason: '' }, 'reason'],
      [{ reason: ' \n\t ' }, 'reason'],
      [{ reason: 'a'.repeat(501) }, 'reason'],
      [{ reason: 3 }, 'reason'],
      [{ reason: 'Phishing', status: 'draft' }, 'status'],
    ])('refuses the body %j', async (body, field) => {
      const admin = await createAdmin();
      const site = await createSite();
      const response = await api(
        'put',
        suspension(site.portfolioId),
        admin.access,
      ).send(body);
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ field });
      expect((await row(site)).status).toBe('published');
    });

    it('stores a reason of 500 characters, then replaces it', async () => {
      const admin = await createAdmin();
      const site = await createSite();
      const longest = 'é'.repeat(500);
      await suspend(admin, site, longest).expect(200);
      expect((await row(site)).suspensionReason).toBe(longest);
      await suspend(admin, site, 'Malware').expect(200);
      expect((await row(site)).suspensionReason).toBe('Malware');
    });

    it.each(['4294967295', '0', 'abc', '1.5'])(
      'answers 404 to the portfolio %s',
      async (id) => {
        const admin = await createAdmin();
        for (const test of [
          api('put', suspension(id), admin.access).send({ reason: 'Phishing' }),
          api('delete', suspension(id), admin.access),
        ]) {
          const response = await test;
          expect(response.status).toBe(404);
          expect(response.body).toEqual({ error: 'Portfolio not found' });
        }
      },
    );
  });

  describe('reports', () => {
    it('lists them newest first, in pages of 20', async () => {
      const admin = await createAdmin();
      const start = Date.parse('2026-12-01T00:00:00Z');
      const ids: number[] = [];
      for (let index = 0; index < 23; index += 1) {
        ids.push(
          await addReport({
            createdAt: new Date(start + Math.floor(index / 2) * DAY),
          }),
        );
      }
      const newest = [...ids].reverse();
      const first = await list(admin);
      expect(first).toMatchObject({ total: 23, page: 1, pageSize: 20 });
      expect(first.items.map(({ id }) => id)).toEqual(newest.slice(0, 20));
      const second = await list(admin, '?page=2');
      expect(second).toMatchObject({ total: 23, page: 2, pageSize: 20 });
      expect(second.items.map(({ id }) => id)).toEqual(newest.slice(20));
      expect(await list(admin, '?page=999999999')).toMatchObject({
        items: [],
        total: 23,
      });
    });

    it('filters by status', async () => {
      const admin = await createAdmin();
      const byStatus = {
        open: await addReport(),
        actioned: await addReport({
          status: 'actioned',
          resolvedAt: new Date(),
        }),
        dismissed: await addReport({
          status: 'dismissed',
          resolvedAt: new Date(),
        }),
      };
      for (const [status, id] of Object.entries(byStatus)) {
        const found = await list(admin, `?status=${status}`);
        expect(found.total).toBe(1);
        expect(found.items.map((item) => item.id)).toEqual([id]);
      }
      expect((await list(admin)).total).toBe(3);
    });

    it('describes a report and its targets', async () => {
      const admin = await createAdmin();
      const site = await createSite();
      const id = await reportOf(site);
      const whole = await addReport({
        portfolioId: site.portfolioId,
        portfolioUsername: site.username,
        message: null,
        createdAt: new Date('2026-01-01T00:00:00Z'),
      });
      const { items } = await list(admin);
      expect(items).toEqual([
        {
          id,
          reason: 'phishing',
          message: 'Looks wrong',
          reporterEmail: null,
          status: 'open',
          createdAt: expect.any(String) as string,
          resolvedAt: null,
          portfolio: {
            id: site.portfolioId,
            username: site.username,
            status: 'published',
            deleted: false,
          },
          project: {
            id: site.projectId,
            slug: 'game',
            title: `${site.username} game`,
            deleted: false,
          },
          targetReports: 1,
        },
        expect.objectContaining({
          id: whole,
          message: null,
          createdAt: '2026-01-01T00:00:00.000Z',
          project: null,
          targetReports: 1,
        }),
      ]);
    });

    it('counts the stored reports of the same target', async () => {
      const admin = await createAdmin();
      const site = await createSite();
      const other = await createSite();
      const project = [await reportOf(site), await reportOf(site)];
      await database.manager.update(Report, project[1], {
        status: 'dismissed',
        resolvedAt: new Date(),
      });
      const whole = [];
      for (let index = 0; index < 3; index += 1) {
        whole.push(
          await addReport({
            portfolioId: site.portfolioId,
            portfolioUsername: site.username,
          }),
        );
      }
      const elsewhere = await reportOf(other);
      const counts = async (query = '') =>
        Object.fromEntries(
          (await list(admin, query)).items.map((item) => [
            item.id,
            item.targetReports,
          ]),
        );
      const expected = {
        [project[0]]: 2,
        [project[1]]: 2,
        [whole[0]]: 3,
        [whole[1]]: 3,
        [whole[2]]: 3,
        [elsewhere]: 1,
      };

      expect(await counts()).toEqual(expected);
      expect(await counts('?status=dismissed')).toEqual({ [project[1]]: 2 });
      const resolved = await resolve(admin, whole[0], 'actioned').expect(200);
      expect(resolved.body).toMatchObject({ targetReports: 3 });

      await api(
        'delete',
        `/api/portfolio/projects/${site.game}`,
        site.access,
      ).expect(204);
      expect(await counts()).toEqual({
        ...expected,
        [project[0]]: null,
        [project[1]]: null,
      });

      await api('delete', '/api/account', site.access)
        .send({ confirmation: site.username })
        .expect(204);
      expect(await counts()).toEqual({
        [project[0]]: null,
        [project[1]]: null,
        [whole[0]]: null,
        [whole[1]]: null,
        [whole[2]]: null,
        [elsewhere]: 1,
      });
    });

    it('hides the reporter e-mail from the administrator who is reported', async () => {
      const reporterEmail = 'visitor@example.org';
      const reported = await createAdmin();
      const other = await createAdmin();
      const site = await createSite(reported);
      const target = {
        portfolioId: site.portfolioId,
        portfolioUsername: site.username,
        reporterEmail,
      };
      const whole = await addReport(target);
      const game = await addReport({
        ...target,
        projectId: site.projectId,
        projectSlug: 'game',
        projectTitle: `${site.username} game`,
      });
      const removed = await addReport({
        ...target,
        projectSlug: 'removed',
        projectTitle: 'Removed game',
      });
      const elsewhere = await addReport({ reporterEmail });

      const own = await list(reported);
      const byId = new Map(own.items.map((item) => [item.id, item]));
      expect(byId.get(whole)).not.toHaveProperty('reporterEmail');
      expect(byId.get(game)).not.toHaveProperty('reporterEmail');
      expect(byId.get(removed)).toMatchObject({ project: { deleted: true } });
      expect(byId.get(removed)).not.toHaveProperty('reporterEmail');
      expect(byId.get(elsewhere)).toMatchObject({ reporterEmail });
      for (const item of (await list(other)).items) {
        expect(item).toMatchObject({ reporterEmail });
      }

      const hidden = await resolve(reported, whole, 'dismissed').expect(200);
      expect(hidden.body).toMatchObject({ id: whole, status: 'dismissed' });
      expect(hidden.body).not.toHaveProperty('reporterEmail');
      const shown = await resolve(other, whole, 'dismissed').expect(200);
      expect(shown.body).toMatchObject({
        id: whole,
        reporterEmail,
        targetReports: 1,
      });
    });

    it.each([
      ['status=closed', 'status'],
      ['status=', 'status'],
      ['page=0', 'page'],
      ['page=-1', 'page'],
      ['page=1.5', 'page'],
      ['page=two', 'page'],
      ['page=1000000000', 'page'],
      ['page=1&page=2', 'page'],
      ['pageSize=100', 'pageSize'],
    ])('refuses the query %s', async (query, field) => {
      const admin = await createAdmin();
      const response = await api('get', `${REPORTS}?${query}`, admin.access);
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ field });
    });

    it('keeps the first outcome and date when resolved twice', async () => {
      const admin = await createAdmin();
      const id = await addReport();
      const first = await resolve(admin, id, 'dismissed');
      expect(first.status).toBe(200);
      expect(first.body).toMatchObject({ id, status: 'dismissed' });
      const { resolvedAt } = first.body as ReportItem;
      expect(Date.now() - Date.parse(resolvedAt!)).toBeLessThan(5000);
      await database.manager.update(Report, id, {
        resolvedAt: new Date('2026-01-01T00:00:00Z'),
      });
      for (const outcome of ['actioned', 'dismissed']) {
        const again = await resolve(admin, id, outcome);
        expect(again.status).toBe(200);
        expect(again.body).toMatchObject({
          status: 'dismissed',
          resolvedAt: '2026-01-01T00:00:00.000Z',
        });
      }
    });

    it('lets only one of two simultaneous outcomes win', async () => {
      const admin = await createAdmin();
      const id = await addReport();
      const responses = await Promise.all([
        resolve(admin, id, 'actioned'),
        resolve(admin, id, 'dismissed'),
      ]);
      expect(responses.map(({ status }) => status)).toEqual([200, 200]);
      const [first, second] = responses.map(({ body }) => body as ReportItem);
      expect(first).toEqual(second);
    });

    it('refuses an unknown report or outcome', async () => {
      const admin = await createAdmin();
      const id = await addReport();
      for (const unknown of ['4294967295', '0', 'abc']) {
        const response = await resolve(admin, unknown, 'actioned');
        expect(response.status).toBe(404);
        expect(response.body).toEqual({ error: 'Report not found' });
      }
      for (const body of [
        {},
        { outcome: 'open' },
        { outcome: 'actioned', status: 'open' },
      ]) {
        await api('post', `${REPORTS}/${id}/resolve`, admin.access)
          .send(body)
          .expect(400);
      }
      expect((await list(admin)).items[0].status).toBe('open');
    });

    it('keeps the reports of a deleted project and account', async () => {
      const admin = await createAdmin();
      const site = await createSite();
      const id = await reportOf(site);

      await api(
        'delete',
        `/api/portfolio/projects/${site.game}`,
        site.access,
      ).expect(204);

      const project = {
        id: null,
        slug: 'game',
        title: `${site.username} game`,
        deleted: true,
      };
      expect((await list(admin)).items).toMatchObject([
        {
          id,
          project,
          portfolio: { id: site.portfolioId, deleted: false },
        },
      ]);

      await api('delete', '/api/account', site.access)
        .send({ confirmation: site.username })
        .expect(204);

      const portfolio = {
        id: null,
        username: site.username,
        status: null,
        deleted: true,
      };
      expect((await list(admin)).items).toMatchObject([
        { id, project, portfolio },
      ]);
      const resolved = await resolve(admin, id, 'actioned').expect(200);
      expect(resolved.body).toMatchObject({
        status: 'actioned',
        project,
        portfolio,
      });
    });

    it('purges what was resolved more than 30 days ago, and nothing else', async () => {
      const ago = (days: number) => new Date(Date.now() - days * DAY);
      await addReport({ status: 'actioned', resolvedAt: ago(31) });
      await addReport({ status: 'dismissed', resolvedAt: ago(31) });
      const recent = await addReport({
        status: 'actioned',
        resolvedAt: ago(29),
        createdAt: ago(200),
      });
      const open = await addReport({ createdAt: ago(200) });
      const purge = app.get(ReportPurgeService);
      for (let run = 0; run < 2; run += 1) {
        await purge.run();
        const left = await database.manager.find(Report, {
          order: { id: 'ASC' },
        });
        expect(left.map(({ id }) => id)).toEqual([recent, open]);
      }
    });
  });

  describe('feedback', () => {
    async function listFeedback(
      admin: Student,
      query = '',
    ): Promise<FeedbackList> {
      const response = await api('get', `${FEEDBACK}${query}`, admin.access);
      expect(response.status).toBe(200);
      expect(response.headers['cache-control']).toBe('no-store');
      return response.body as FeedbackList;
    }

    function handle(admin: Student, id: number | string): request.Test {
      return api('post', `${FEEDBACK}/${id}/resolve`, admin.access);
    }

    it('lists the messages newest first, in pages of 20', async () => {
      const admin = await createAdmin();
      const start = Date.parse('2026-12-01T00:00:00Z');
      const ids: number[] = [];
      for (let index = 0; index < 23; index += 1) {
        ids.push(
          await addFeedback(admin.id, {
            createdAt: new Date(start + Math.floor(index / 2) * DAY),
          }),
        );
      }
      const newest = [...ids].reverse();
      const first = await listFeedback(admin);
      expect(first).toMatchObject({ total: 23, page: 1, pageSize: 20 });
      expect(first.items.map(({ id }) => id)).toEqual(newest.slice(0, 20));
      const second = await listFeedback(admin, '?page=2');
      expect(second).toMatchObject({ total: 23, page: 2, pageSize: 20 });
      expect(second.items.map(({ id }) => id)).toEqual(newest.slice(20));
      expect(await listFeedback(admin, '?page=999999999')).toMatchObject({
        items: [],
        total: 23,
      });
    });

    it('filters them by state', async () => {
      const admin = await createAdmin();
      const byStatus = {
        open: await addFeedback(admin.id),
        resolved: await addFeedback(admin.id, { resolvedAt: new Date() }),
      };
      for (const [status, id] of Object.entries(byStatus)) {
        const found = await listFeedback(admin, `?status=${status}`);
        expect(found.total).toBe(1);
        expect(found.items).toMatchObject([{ id, status }]);
      }
      expect((await listFeedback(admin)).total).toBe(2);
    });

    it('describes a message and its author, with or without a portfolio', async () => {
      const admin = await createAdmin();
      const site = await createSite();
      const without = await createStudent();
      const createdAt = new Date('2026-01-02T00:00:00Z');
      const older = await addFeedback(without.id, {
        page: '/',
        message: 'No portfolio yet',
        createdAt: new Date('2026-01-01T00:00:00Z'),
        resolvedAt: createdAt,
      });
      const newer = await addFeedback(site.id, {
        createdAt,
        browser: 'Firefox 142',
        system: 'Linux',
      });

      expect((await listFeedback(admin)).items).toStrictEqual([
        {
          id: newer,
          page: '/projects',
          message: 'Stuck here',
          browser: 'Firefox 142',
          system: 'Linux',
          status: 'open',
          createdAt: createdAt.toISOString(),
          resolvedAt: null,
          author: { username: site.username, email: site.email },
        },
        {
          id: older,
          page: '/',
          message: 'No portfolio yet',
          browser: null,
          system: null,
          status: 'resolved',
          createdAt: '2026-01-01T00:00:00.000Z',
          resolvedAt: createdAt.toISOString(),
          author: { username: null, email: without.email },
        },
      ]);
    });

    it.each([
      ['status=closed', 'status'],
      ['status=', 'status'],
      ['page=0', 'page'],
      ['page=two', 'page'],
      ['page=1000000000', 'page'],
      ['page=1&page=2', 'page'],
      ['pageSize=100', 'pageSize'],
    ])('refuses the query %s', async (query, field) => {
      const admin = await createAdmin();
      const response = await api('get', `${FEEDBACK}?${query}`, admin.access);
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ field });
    });

    it('marks a message handled and keeps the first date', async () => {
      const admin = await createAdmin();
      const author = await createStudent();
      const id = await addFeedback(author.id);
      const first = await handle(admin, id);
      expect(first.status).toBe(200);
      expect(first.body).toMatchObject({
        id,
        status: 'resolved',
        author: { username: null, email: author.email },
      });
      const { resolvedAt } = first.body as FeedbackItem;
      expect(Math.abs(Date.now() - Date.parse(resolvedAt!))).toBeLessThan(5000);
      await database.manager.update(FeedbackMessage, id, {
        resolvedAt: new Date('2026-01-01T00:00:00Z'),
      });
      const again = await handle(admin, id);
      expect(again.status).toBe(200);
      expect(again.body).toMatchObject({
        status: 'resolved',
        resolvedAt: '2026-01-01T00:00:00.000Z',
      });
    });

    it('gives the same answer to two simultaneous resolves', async () => {
      const admin = await createAdmin();
      const id = await addFeedback(admin.id);
      const responses = await Promise.all([
        handle(admin, id),
        handle(admin, id),
      ]);
      expect(responses.map(({ status }) => status)).toEqual([200, 200]);
      const [first, second] = responses.map(({ body }) => body as FeedbackItem);
      expect(first).toEqual(second);
      expect(first.status).toBe('resolved');
    });

    it('answers 404 to an unknown or malformed message', async () => {
      const admin = await createAdmin();
      const id = await addFeedback(admin.id);
      for (const unknown of ['4294967295', '0', 'abc', '1.5']) {
        const response = await handle(admin, unknown);
        expect(response.status).toBe(404);
        expect(response.body).toEqual({ error: 'Feedback message not found' });
      }
      expect((await listFeedback(admin)).items).toMatchObject([
        { id, status: 'open' },
      ]);
    });
  });

  describe('milestones', () => {
    const SIGNED_UP = new Date('2026-01-01T00:00:00Z');
    const after = (seconds: number) =>
      new Date(SIGNED_UP.getTime() + seconds * 1000);

    async function signedUp(student: Student): Promise<Student> {
      await database.manager.update(User, student.id, { createdAt: SIGNED_UP });
      return student;
    }

    async function member(
      portfolio?: Parameters<DataSource['manager']['update']>[2],
    ): Promise<void> {
      const student = await signedUp(await createStudent());
      if (portfolio) {
        await api('post', '/api/portfolio', student.access)
          .send({
            username: `member-${student.githubId}`,
            template: 'signature',
            acceptsTerms: true,
          })
          .expect(201);
        await database.manager.update(
          Portfolio,
          { userId: student.id },
          portfolio,
        );
      }
    }

    async function totals(admin: Student): Promise<unknown> {
      const response = await api('get', MILESTONES, admin.access);
      expect(response.status).toBe(200);
      expect(response.headers['cache-control']).toBe('no-store');
      return response.body;
    }

    it('counts the accounts of each step, with the median delays', async () => {
      const admin = await signedUp(await createAdmin());
      await member();
      await member({});
      await member({
        status: 'published',
        firstPublishedAt: after(60),
        linkCopiedAt: after(120),
      });
      await member({
        status: 'draft',
        firstPublishedAt: after(600),
        linkCopiedAt: after(1201),
      });
      await member({ status: 'suspended', firstPublishedAt: after(7200) });
      await member({ status: 'published' });
      await member({ status: 'draft', firstPublicationUndated: true });

      expect(await totals(admin)).toEqual({
        accounts: 8,
        published: 5,
        publishedUndated: 2,
        medianSecondsToPublish: 600,
        linkCopied: 2,
        medianSecondsToLinkCopy: 661,
      });
    });

    it('gives no median while nothing is dated', async () => {
      const admin = await createAdmin();
      await member({ status: 'published' });

      expect(await totals(admin)).toEqual({
        accounts: 2,
        published: 1,
        publishedUndated: 1,
        medianSecondsToPublish: null,
        linkCopied: 0,
        medianSecondsToLinkCopy: null,
      });
    });

    it('never gives a negative delay', async () => {
      const admin = await createAdmin();
      await member({
        status: 'published',
        firstPublishedAt: after(-3600),
        linkCopiedAt: after(-60),
      });

      expect(await totals(admin)).toMatchObject({
        medianSecondsToPublish: 0,
        medianSecondsToLinkCopy: 0,
      });
    });

    it('answers zeros and no median without any account', async () => {
      const repository = new TypeOrmMilestoneRepository(
        database.getRepository(User),
      );

      expect(await repository.getTotals()).toEqual({
        accounts: 0,
        published: 0,
        publishedUndated: 0,
        medianSecondsToPublish: null,
        linkCopied: 0,
        medianSecondsToLinkCopy: null,
      });
    });
  });

  describe('AI usage', () => {
    it('gives nothing when CV import is not configured, without caching', async () => {
      const admin = await createAdmin();
      const response = await api('get', AI_USAGE, admin.access);
      expect(response.status).toBe(200);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.body).toEqual({ usage: null });
    });
  });

  describe('grant command', () => {
    function grant(...args: string[]) {
      return spawnSync('pnpm', ['run', '--silent', 'admin:grant', ...args], {
        cwd: BACKEND_ROOT,
        env: process.env,
        encoding: 'utf8',
        shell: process.platform === 'win32',
      });
    }

    it('names an existing account an administrator, once', async () => {
      const student = await createStudent();
      await api('get', REPORTS, student.access).expect(404);

      const first = grant(student.email);

      expect(first.status).toBe(0);
      expect(first.stdout.trim()).toBe(
        `Account ${student.id} is now an administrator`,
      );
      await api('get', REPORTS, student.access).expect(200);
      const second = grant(student.email);
      expect(second.status).toBe(0);
      expect(second.stdout.trim()).toBe(
        `Account ${student.id} is already an administrator`,
      );
    });

    it('changes nothing without a known account', async () => {
      const student = await createStudent();
      for (const [args, message] of [
        [[], 'Usage:'],
        [[''], 'Usage:'],
        [[student.email, student.email], 'Usage:'],
        [['nobody@example.org'], 'No account has this e-mail address'],
      ] as const) {
        const result = grant(...args);
        expect(result.status).toBe(1);
        expect(result.stderr).toContain(message);
        expect(result.stdout).toBe('');
      }
      expect(await database.manager.countBy(User, { role: 'admin' })).toBe(0);
    });
  });
});
