import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { Project } from '../src/projects/entities/project.entity.js';
import { createPublicId } from '../src/projects/public-id.js';
import { Report } from '../src/reports/entities/report.entity.js';
import type { ReportRepository } from '../src/reports/persistence/report.repository.js';
import { ReportPurgeService } from '../src/reports/services/report-purge.service.js';
import { TURNSTILE_VERIFY_URL } from '../src/reports/services/turnstile.service.js';
import { User } from '../src/users/entities/user.entity.js';
import { createTestApp } from './support/create-test-app.js';
import { FakeGithub, profile } from './support/fake-github.js';
import { FakeTurnstile } from './support/fake-turnstile.js';
import { queryFailure } from './support/query-failure.js';
import { signIn } from './support/sign-in.js';
import { openTestDatabase } from './support/test-database.js';

const APP = 'http://app.localhost:5173';
const APP_HOST = 'app.localhost:5173';
const SITE = 'http://localhost:3000';
const SITE_HOST = 'localhost:3000';
const REPORTS = '/api/reports';
const ADMIN_REPORTS = '/api/admin/reports';
const EMAIL = 'reporter@example.org';
const MESSAGE = 'This page asks for my password';
const DAY = 24 * 60 * 60 * 1000;

interface Student {
  id: number;
  access: string;
}

interface Site extends Student {
  portfolioId: number;
  username: string;
  projectId: number;
}

interface ReportItem {
  id: number;
  reporterEmail: string | null;
  portfolio: Record<string, unknown>;
  project: Record<string, unknown> | null;
}

describe('reporting a portfolio or a project', () => {
  let app: NestExpressApplication;
  let database: DataSource;
  let github: FakeGithub;
  let turnstile: FakeTurnstile;
  let students = 0;
  let visitors = 0;

  function nextIp(): string {
    visitors += 1;
    return `10.56.${Math.floor(visitors / 250)}.${visitors % 250}`;
  }

  function api(
    method: 'get' | 'post' | 'put' | 'delete',
    url: string,
    cookie?: string,
  ): request.Test {
    const test = request(app.getHttpServer())
      [method](url)
      .set('Host', APP_HOST)
      .set('Origin', APP)
      .set('X-Forwarded-For', nextIp());
    return cookie ? test.set('Cookie', cookie) : test;
  }

  function visit(url: string): request.Test {
    return request(app.getHttpServer()).get(url).set('Host', SITE_HOST);
  }

  function report(
    body: object,
    {
      origin = APP,
      ip = nextIp(),
    }: { origin?: string | null; ip?: string } = {},
  ): request.Test {
    const test = request(app.getHttpServer())
      .post(REPORTS)
      .set('Host', APP_HOST)
      .set('X-Forwarded-For', ip);
    return (origin === null ? test : test.set('Origin', origin)).send(body);
  }

  function filled(portfolio: string, changes: object = {}) {
    return {
      portfolio,
      reason: 'phishing',
      turnstileToken: turnstile.issue(),
      ...changes,
    };
  }

  async function createStudent(): Promise<Student> {
    students += 1;
    const email = `report-spec-${students}@example.org`;
    const access = await signIn(
      app,
      github,
      profile(5600 + students, `report-spec-${students}`, email),
      nextIp(),
    );
    const { id } = await database.manager.findOneByOrFail(User, { email });
    return { id, access };
  }

  async function createSite(): Promise<Site> {
    const owner = await createStudent();
    const username = `reported-${students}`;
    await api('post', '/api/portfolio', owner.access)
      .send({ username, template: 'signature', acceptsTerms: true })
      .expect(201);
    const { id: portfolioId } = await database.manager.findOneByOrFail(
      Portfolio,
      { userId: owner.id },
    );
    const projectId = await addProject(portfolioId, 'game', `${username} game`);
    await api('put', '/api/portfolio/publication', owner.access).expect(200);
    return { ...owner, portfolioId, username, projectId };
  }

  async function addProject(
    portfolioId: number,
    slug: string,
    name: string,
    published = true,
  ): Promise<number> {
    const { identifiers } = await database.manager.insert(Project, {
      publicId: createPublicId(),
      portfolioId,
      slug,
      source: 'link',
      name,
      description: { fr: 'Jeu' },
      stack: [],
      contributors: [],
      demoUrl: 'https://example.com/demo',
      published,
      featured: true,
      position: published ? 0 : 1,
    });
    return (identifiers[0] as { id: number }).id;
  }

  async function createAdmin(): Promise<Student> {
    const admin = await createStudent();
    await database.manager.update(User, admin.id, { role: 'admin' });
    return admin;
  }

  async function adminList(admin: Student): Promise<ReportItem[]> {
    const response = await api('get', ADMIN_REPORTS, admin.access).expect(200);
    return (response.body as { items: ReportItem[] }).items;
  }

  function stored(): Promise<Report[]> {
    return database.manager.find(Report, { order: { id: 'ASC' } });
  }

  async function emptyContent(): Promise<void> {
    await database.manager.deleteAll(Report);
    await database.manager.deleteAll(User);
  }

  beforeAll(async () => {
    database = await openTestDatabase();
    app = await createTestApp({ origins: {}, trustProxyHops: 1 });
    await app.listen(0);
  });

  beforeEach(async () => {
    github = new FakeGithub();
    turnstile = new FakeTurnstile();
    vi.stubGlobal('fetch', (url: string, init: RequestInit) =>
      url === TURNSTILE_VERIFY_URL
        ? turnstile.fetch(init)
        : github.fetch(url, init),
    );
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

  it('gives the site key of the challenge without a session', async () => {
    const response = await request(app.getHttpServer())
      .get(`${REPORTS}/challenge`)
      .set('Host', APP_HOST);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ siteKey: 'test-turnstile-site-key' });
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  describe('an accepted report', () => {
    it('keeps a copy of the reported portfolio', async () => {
      const site = await createSite();
      const body = filled(site.username, {
        message: `  ${MESSAGE} <b>now</b>  `,
        email: ` ${EMAIL} `,
      });
      const response = await report(body);
      expect(response.status).toBe(204);
      expect(response.text).toBe('');
      expect(response.headers['cache-control']).toBe('no-store');
      expect(await stored()).toEqual([
        expect.objectContaining({
          portfolioId: site.portfolioId,
          portfolioUsername: site.username,
          projectId: null,
          projectSlug: null,
          projectTitle: null,
          reason: 'phishing',
          message: `${MESSAGE} <b>now</b>`,
          reporterEmail: EMAIL,
          status: 'open',
          resolvedAt: null,
        }),
      ]);
      expect(turnstile.requests).toEqual([
        {
          secret: 'test-turnstile-secret-key',
          response: body.turnstileToken,
        },
      ]);
    });

    it('keeps a copy of the reported project', async () => {
      const site = await createSite();
      await report(
        filled(site.username, {
          project: 'game',
          reason: 'malware',
          message: ' ',
          email: '',
        }),
      ).expect(204);
      expect(await stored()).toEqual([
        expect.objectContaining({
          portfolioId: site.portfolioId,
          portfolioUsername: site.username,
          projectId: site.projectId,
          projectSlug: 'game',
          projectTitle: `${site.username} game`,
          reason: 'malware',
          message: null,
          reporterEmail: null,
        }),
      ]);
    });

    it('is shown to administrators, after the target is deleted too', async () => {
      const admin = await createAdmin();
      const site = await createSite();
      await report(
        filled(site.username, { project: 'game', email: EMAIL }),
      ).expect(204);
      const copy = {
        reporterEmail: EMAIL,
        portfolio: expect.objectContaining({
          username: site.username,
        }) as object,
        project: expect.objectContaining({
          slug: 'game',
          title: `${site.username} game`,
        }) as object,
      };
      expect(await adminList(admin)).toEqual([expect.objectContaining(copy)]);

      await database.manager.delete(Project, site.projectId);
      expect(await adminList(admin)).toEqual([
        expect.objectContaining({
          ...copy,
          project: {
            id: null,
            slug: 'game',
            title: `${site.username} game`,
            deleted: true,
          },
        }),
      ]);

      await database.manager.delete(User, site.id);
      expect(await adminList(admin)).toEqual([
        expect.objectContaining({
          ...copy,
          portfolio: {
            id: null,
            username: site.username,
            status: null,
            deleted: true,
          },
        }),
      ]);
    });

    it('is erased with its e-mail address 30 days after it is handled', async () => {
      const admin = await createAdmin();
      const site = await createSite();
      await report(filled(site.username, { email: EMAIL })).expect(204);
      const [{ id }] = await stored();
      await api('post', `${ADMIN_REPORTS}/${id}/resolve`, admin.access)
        .send({ outcome: 'dismissed' })
        .expect(200);
      vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
      await app.get(ReportPurgeService).run();
      expect(await stored()).toHaveLength(1);
      await database.manager.update(Report, id, {
        resolvedAt: new Date(Date.now() - 31 * DAY),
      });
      await app.get(ReportPurgeService).run();
      expect(await stored()).toEqual([]);
    });
  });

  describe('the challenge', () => {
    async function refused(body: object, status: number, code: string) {
      const response = await report(body);
      expect(response.status).toBe(status);
      expect(response.body).toEqual({
        error:
          status === 400
            ? 'Challenge failed'
            : 'Challenge verification unavailable',
        code,
      });
      expect(await stored()).toEqual([]);
    }

    it.each([
      ['no', undefined],
      ['an empty', ''],
      ['a false', 'forged-token'],
    ])('refuses %s token', async (_, turnstileToken) => {
      const site = await createSite();
      await refused(
        filled(site.username, { turnstileToken, email: EMAIL }),
        400,
        'challenge_failed',
      );
    });

    it('refuses a token already used', async () => {
      const site = await createSite();
      const body = filled(site.username);
      await report(body).expect(204);
      await database.manager.deleteAll(Report);
      await refused(body, 400, 'challenge_failed');
    });

    it.each(['network', 'status'] as const)(
      'refuses the report when the service has a %s outage',
      async (outage) => {
        const site = await createSite();
        const logged = vi
          .spyOn(Logger.prototype, 'error')
          .mockImplementation(() => {});
        turnstile.outage = outage;
        const body = filled(site.username, {
          message: MESSAGE,
          email: EMAIL,
        });
        await refused(body, 503, 'challenge_unavailable');
        expect(logged).toHaveBeenCalledOnce();
        for (const secret of [
          MESSAGE,
          EMAIL,
          site.username,
          body.turnstileToken,
          'test-turnstile-secret-key',
        ]) {
          expect(String(logged.mock.calls[0][0])).not.toContain(secret);
        }
      },
    );
  });

  it('answers an unknown or hidden target like an accepted report', async () => {
    const site = await createSite();
    const draft = await createSite();
    const suspended = await createSite();
    await database.manager.update(Portfolio, draft.portfolioId, {
      status: 'draft',
    });
    await database.manager.update(Portfolio, suspended.portfolioId, {
      status: 'suspended',
    });
    await addProject(site.portfolioId, 'hidden', 'Hidden', false);
    await addProject(draft.portfolioId, 'elsewhere', 'Elsewhere');

    const answer = async (changes: object) => {
      const { status, text, headers } = await report(
        filled(site.username, { email: EMAIL, ...changes }),
      );
      const stable = Object.entries(headers).filter(
        ([name]) => name !== 'date' && !name.startsWith('x-ratelimit'),
      );
      return { status, text, headers: Object.fromEntries(stable) };
    };

    const accepted = await answer({});
    expect(accepted.status).toBe(204);
    await database.manager.deleteAll(Report);
    for (const target of [
      { portfolio: 'nobody-here' },
      { portfolio: 'admin' },
      { portfolio: 'Not A Name' },
      { portfolio: draft.username },
      { portfolio: suspended.username },
      { portfolio: draft.username, project: 'game' },
      { portfolio: suspended.username, project: 'game' },
      { project: 'hidden' },
      { project: 'missing' },
      { project: 'elsewhere' },
      { project: 'Not A Slug' },
    ]) {
      expect(await answer(target), JSON.stringify(target)).toEqual(accepted);
    }
    expect(await stored()).toEqual([]);
  });

  it('accepts a message of 1000 characters, counted as code points', async () => {
    const site = await createSite();
    const message = '🚩'.repeat(1000);
    await report(filled(site.username, { message })).expect(204);
    expect((await stored())[0].message).toBe(message);
  });

  it.each([
    [{ message: 'a'.repeat(1001) }, 'message'],
    [{ email: `${'a'.repeat(243)}@example.org` }, 'email'],
    [{ email: 'reporter' }, 'email'],
    [{ email: 7 }, 'email'],
    [{ reason: 'spam' }, 'reason'],
    [{ reason: undefined }, 'reason'],
    [{ portfolio: undefined }, 'portfolio'],
    [{ portfolio: '' }, 'portfolio'],
    [{ portfolio: 'a'.repeat(201) }, 'portfolio'],
    [{ project: '' }, 'project'],
    [{ turnstileToken: 'a'.repeat(2049) }, 'turnstileToken'],
    [{ status: 'actioned' }, 'status'],
    [{ reporterEmail: EMAIL }, 'reporterEmail'],
  ])('refuses %j', async (changes, field) => {
    const site = await createSite();
    const response = await report(filled(site.username, changes));
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ field });
    expect(await stored()).toEqual([]);
    expect(turnstile.requests).toEqual([]);
  });

  it.each([null, SITE, 'null', 'http://evil.app.localhost:5173'])(
    'refuses the origin %s',
    async (origin) => {
      const site = await createSite();
      await report(filled(site.username), { origin }).expect(403);
      expect(await stored()).toEqual([]);
      expect(turnstile.requests).toEqual([]);
    },
  );

  it('takes 10 reports an hour from one address', async () => {
    const site = await createSite();
    const ip = nextIp();
    for (let index = 0; index < 10; index += 1) {
      await report(filled(site.username), { ip }).expect(204);
    }
    const beyond = await report(filled(site.username), { ip });
    expect(beyond.status).toBe(429);
    expect(Number(beyond.headers['retry-after'])).toBeGreaterThan(3500);
    expect(turnstile.requests).toHaveLength(10);
    expect(await stored()).toHaveLength(10);
    await report(filled(site.username)).expect(204);
  });

  it('says that a report was not saved, without logging it', async () => {
    const site = await createSite();
    const logged: unknown[] = [];
    for (const level of ['log', 'warn', 'error'] as const) {
      vi.spyOn(Logger.prototype, level).mockImplementation((...line) => {
        logged.push(...line);
      });
    }
    vi.spyOn(
      app.get<ReportRepository>('ReportsRepository'),
      'record',
    ).mockRejectedValue(queryFailure());
    const response = await report(
      filled(site.username, { message: MESSAGE, email: EMAIL }),
    );
    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: 'Internal server error' });
    expect(logged).toEqual(['Unexpected error: QueryFailedError']);
    expect(await stored()).toEqual([]);
  });

  describe('the link on the portfolios', () => {
    const PAGES = [
      '',
      '/about',
      '/projects',
      '/projects/game',
      '/contact',
      '/achievements',
    ];

    function reportLinks(html: string): string[] {
      return [...html.matchAll(/<a class="pl-report"[^>]*>[^<]*<\/a>/g)].map(
        ([link]) => link,
      );
    }

    async function createBilingualSite(): Promise<Site> {
      const site = await createSite();
      await database.manager.update(Portfolio, site.portfolioId, {
        headline: { fr: 'Développeuse', en: 'Developer' },
        config: { version: 1, achievements: true },
      });
      return site;
    }

    function link(query: string, label: string): string {
      const url = `${APP}/report?${query}`.replaceAll('&', '&amp;');
      return `<a class="pl-report" href="${url}" rel="nofollow">${label}</a>`;
    }

    it.each(['signature', 'minimal'])(
      'is on every page of the %s template, with the page and its language',
      async (template) => {
        const { username } = await createBilingualSite();
        for (const page of PAGES) {
          for (const [locale, noun] of [
            ['fr', ['Signaler ce portfolio', 'Signaler ce projet']],
            ['en', ['Report this portfolio', 'Report this project']],
          ] as const) {
            const url = `/${username}${page}?lang=${locale}&template=${template}`;
            const response = await visit(url).expect(200);
            const isProject = page === '/projects/game';
            expect(reportLinks(response.text), url).toEqual([
              link(
                `portfolio=${username}${isProject ? '&project=game' : ''}&lang=${locale}`,
                noun[isProject ? 1 : 0],
              ),
            ]);
            const policy = response.headers['content-security-policy'];
            expect(policy).not.toContain('cloudflare');
            expect(policy).toContain("form-action 'none'");
            expect(response.text).not.toContain('challenges.cloudflare.com');
          }
        }
      },
    );

    it('is absent from a private preview', async () => {
      const { username, access } = await createBilingualSite();
      const created = await api(
        'post',
        '/api/portfolio/preview',
        access,
      ).expect(201);
      const { pathname } = new URL((created.body as { url: string }).url);
      for (const page of PAGES) {
        const response = await visit(`${pathname}${page}`).expect(200);
        expect(response.text, page).not.toContain('pl-report');
        expect(response.text, page).not.toContain('/report?');
      }
      expect((await visit(`/${username}`)).text).toContain('pl-report');
    });
  });
});
