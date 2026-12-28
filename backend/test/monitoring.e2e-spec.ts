import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { readFileSync } from 'node:fs';
import { request as openRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import request from 'supertest';
import { Like } from 'typeorm';
import { SignInService } from '../src/auth/services/sign-in.service.js';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter.js';
import type { FeedbackRepository } from '../src/feedback/persistence/feedback.repository.js';
import { SEND_TIMEOUT_MS } from '../src/monitoring/services/bugsink-client.service.js';
import { PortfoliosService } from '../src/portfolios/services/portfolios.service.js';
import { Project } from '../src/projects/entities/project.entity.js';
import { ProjectsService } from '../src/projects/services/projects.service.js';
import { SitePagesService } from '../src/rendering/services/site-pages.service.js';
import { Report } from '../src/reports/entities/report.entity.js';
import type { ReportRepository } from '../src/reports/persistence/report.repository.js';
import { TURNSTILE_VERIFY_URL } from '../src/reports/services/turnstile.service.js';
import { User } from '../src/users/entities/user.entity.js';
import { createTestApp } from './support/create-test-app.js';
import {
  FAKE_BUGSINK_DSN,
  FAKE_BUGSINK_URL,
  FakeBugsink,
} from './support/fake-bugsink.js';
import { FakeGithub, profile } from './support/fake-github.js';
import { FakeTurnstile } from './support/fake-turnstile.js';
import { MULTIPART_TYPE, partHeader } from './support/multipart.js';
import { type DemoContent, openDemoContent } from './support/seed-demos.js';
import { signIn } from './support/sign-in.js';

const APP = 'http://app.localhost:5173';
const APP_HOST = 'app.localhost:5173';
const SITE = 'http://localhost:3000';
const SITE_HOST = 'localhost:3000';
const COOKIE = 'private-cookie-value';
const TOKEN = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiI0MiJ9.c2lnbmF0dXJl';
const EMAIL = 'grace@example.org';
const IP = '203.0.113.77';
const TYPED = 'my private words';
const PRIVATE = [COOKIE, TOKEN, EMAIL, IP, TYPED];

const { version } = JSON.parse(
  readFileSync(path.resolve(import.meta.dirname, '../package.json'), 'utf8'),
) as { version: string };

function privateError(): Error {
  return Object.assign(
    new Error(`${COOKIE} ${TOKEN} ${EMAIL} ${IP} ${TYPED}`),
    { email: EMAIL, token: TOKEN, ip: IP, body: TYPED },
  );
}

describe('error tracking', () => {
  let app: NestExpressApplication;
  let untracked: NestExpressApplication;
  let content: DemoContent;
  let game: Project;
  let bugsink: FakeBugsink;
  let github: FakeGithub;
  let turnstile: FakeTurnstile;
  let visitors = 0;
  let students = 0;

  function nextIp(): string {
    visitors += 1;
    return `10.66.${Math.floor(visitors / 250)}.${visitors % 250}`;
  }

  function api(
    method: 'get' | 'post' | 'put',
    url: string,
    { target = app, origin = APP, ip = nextIp() } = {},
  ): request.Test {
    return request(target.getHttpServer())
      [method](url)
      .set('Host', APP_HOST)
      .set('Origin', origin)
      .set('X-Forwarded-For', ip);
  }

  function visit(url: string, target = app): request.Test {
    return request(target.getHttpServer()).get(url).set('Host', SITE_HOST);
  }

  function open(url = '/', target = app): request.Test {
    return request(target.getHttpServer())
      .get(url)
      .set('Host', `${game.publicId}.projects.localhost:3000`);
  }

  function countView(target = app): request.Test {
    return request(target.getHttpServer())
      .post('/_views/firedrox')
      .set('Host', SITE_HOST)
      .set('Origin', SITE)
      .set('X-Forwarded-For', nextIp());
  }

  function report(changes: object = {}, target = app): request.Test {
    return api('post', '/api/reports', { target }).send({
      portfolio: 'firedrox',
      reason: 'phishing',
      message: TYPED,
      email: EMAIL,
      turnstileToken: turnstile.issue(),
      ...changes,
    });
  }

  function stored(): Promise<Report[]> {
    return content.database.manager.find(Report, { order: { id: 'ASC' } });
  }

  async function removeStudents(): Promise<void> {
    await content.database.manager.delete(User, {
      email: Like('monitoring-%'),
    });
  }

  async function settle(): Promise<void> {
    await delay(50);
  }

  function expectNothingPrivate(): void {
    for (const { body } of bugsink.requests) {
      for (const secret of PRIVATE) {
        expect(body).not.toContain(secret);
      }
    }
  }

  beforeAll(async () => {
    content = await openDemoContent();
    await content.database.manager.deleteAll(Report);
    app = await createTestApp({
      origins: {},
      trustProxyHops: 1,
      bugsinkDsn: FAKE_BUGSINK_DSN,
      examplePortfolio: 'firedrox',
      rateLimits: { view: { limit: 1, windowMs: 60_000, by: 'address' } },
    });
    untracked = await createTestApp({ origins: {}, trustProxyHops: 1 });
    await app.listen(0);
    game = await content.database.manager.findOneByOrFail(Project, {
      slug: 'orbite',
    });
  });

  beforeEach(() => {
    bugsink = new FakeBugsink();
    github = new FakeGithub();
    turnstile = new FakeTurnstile();
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      if (url === FAKE_BUGSINK_URL) {
        return bugsink.fetch(init);
      }
      return url === TURNSTILE_VERIFY_URL
        ? turnstile.fetch(init)
        : github.fetch(url, init);
    });
    vi.spyOn(Logger.prototype, 'error').mockReturnValue();
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    await content.database.manager.deleteAll(Report);
  });

  afterAll(async () => {
    await app.close();
    await untracked.close();
    await content.close();
  });

  describe('an unexpected error', () => {
    function expectOne(transaction: string): void {
      expect(bugsink.events).toEqual([
        expect.objectContaining({
          level: 'error',
          release: version,
          environment: 'test',
          transaction,
        }),
      ]);
      expect(bugsink.requests[0].headers['X-Sentry-Auth']).toContain(
        'sentry_key=fakekey',
      );
      const [{ exception }] = bugsink.events;
      expect(exception?.values[0].stacktrace?.frames).toContainEqual(
        expect.objectContaining({ in_app: true }),
      );
      expectNothingPrivate();
    }

    it('on an API route is sent without anything of the request', async () => {
      const reports = app.get<ReportRepository>('ReportsRepository');
      vi.spyOn(reports, 'record').mockRejectedValue(privateError());
      await report()
        .set('Cookie', `accessToken=${COOKIE}`)
        .set('Authorization', `Bearer ${TOKEN}`)
        .set('X-Forwarded-For', IP)
        .expect(500);
      await settle();
      expectOne('POST /api/reports');
    });

    it('on a feedback message is sent without the message or the e-mail', async () => {
      const email = 'monitoring-feedback@example.org';
      const access = await signIn(
        app,
        github,
        profile(6599, 'monitoring-feedback', email),
        nextIp(),
      );
      vi.spyOn(
        app.get<FeedbackRepository>('FeedbackRepository'),
        'record',
      ).mockRejectedValue(privateError());

      await api('post', '/api/feedback')
        .set('Cookie', access)
        .send({ message: TYPED, page: '/projects' })
        .expect(500);
      await settle();

      expectOne('POST /api/feedback');
      expect(bugsink.requests[0].body).not.toContain(email);
      await removeStudents();
    });

    it('on a portfolio page is sent with the pattern of the address', async () => {
      vi.spyOn(app.get(SitePagesService), 'render').mockRejectedValue(
        privateError(),
      );
      await visit(`/firedrox?lang=fr&email=${EMAIL}`)
        .set('Cookie', `accessToken=${COOKIE}`)
        .expect(500);
      await settle();
      expectOne('GET /_site/:username');
      expect(bugsink.requests[0].body).not.toContain('firedrox');
    });

    it('on a project file is sent', async () => {
      vi.spyOn(
        app.get(ProjectsService),
        'getPublishedFileKey',
      ).mockRejectedValue(privateError());
      await open('/style.css').set('Cookie', COOKIE).expect(500);
      await settle();
      expectOne('GET /_projects/:publicId/*path');
      expect(bugsink.requests[0].body).not.toContain(game.publicId);
    });

    it('on a missing page is sent when its portfolio cannot be read', async () => {
      vi.spyOn(
        app.get(SitePagesService),
        'findNotFoundPortfolio',
      ).mockRejectedValue(privateError());
      await visit('/firedrox/unknown').expect(404);
      await settle();
      expectOne('GET /_site/{*path}');
    });

    it('on the example of the home page is sent', async () => {
      vi.spyOn(app.get(PortfoliosService), 'getPublished').mockRejectedValue(
        privateError(),
      );
      await visit('/').expect(200);
      await settle();
      expectOne('GET /_site');
    });

    it('at sign-in is sent from the pattern of the callback', async () => {
      vi.spyOn(app.get(SignInService), 'complete').mockRejectedValue(
        privateError(),
      );
      const response = await api(
        'get',
        `/api/auth/github/callback?code=${TOKEN}`,
      );
      expect(response.headers.location).toBe(`${APP}/login?error=server_error`);
      await settle();
      expectOne('GET /api/auth/github/callback');
    });

    it('absorbed by the server is sent, database errors included', async () => {
      await content.database.query(
        'RENAME TABLE daily_views TO daily_views_off',
      );
      try {
        await countView().expect(204);
      } finally {
        await content.database.query(
          'RENAME TABLE daily_views_off TO daily_views',
        );
      }
      await settle();
      expectOne('POST views');
      expect(bugsink.events[0].exception?.values[0]).toMatchObject({
        type: 'QueryFailedError',
        value: 'ER_NO_SUCH_TABLE',
      });
      expect(bugsink.requests[0].body).not.toContain('daily_views');
    });
  });

  describe('an expected answer', () => {
    it.each([
      [400, () => report({ reason: 'unknown' })],
      [400, () => api('get', '/api/%')],
      [400, () => visit('/%')],
      [400, () => open('/%')],
      [401, () => api('get', '/api/portfolio')],
      [403, () => api('post', '/api/reports', { origin: SITE }).send({})],
      [404, () => api('get', `/api/unknown/${EMAIL}`)],
      [404, () => visit('/nobody')],
      [404, () => visit('/firedrox/unknown')],
      [404, () => open('/unknown.js')],
      [413, () => report({ message: 'a'.repeat(200_000) })],
    ])('with the status %i sends nothing', async (status, send) => {
      expect((await send()).status).toBe(status);
      await settle();
      expect(bugsink.requests).toEqual([]);
    });

    it('with the status 429 sends nothing', async () => {
      const ip = nextIp();
      await countView().set('X-Forwarded-For', ip).expect(204);
      await countView().set('X-Forwarded-For', ip).expect(429);
      await settle();
      expect(bugsink.requests).toEqual([]);
    });

    it('with a deliberate 503 sends nothing', async () => {
      turnstile.outage = 'status';
      vi.spyOn(Logger.prototype, 'warn').mockReturnValue();
      await report().expect(503);
      await settle();
      expect(bugsink.requests).toEqual([]);
    });
  });

  describe('a visitor who leaves', () => {
    async function createStudent(): Promise<string> {
      students += 1;
      const email = `monitoring-${students}@example.org`;
      const access = await signIn(
        app,
        github,
        profile(6600 + students, `monitoring-${students}`, email),
        nextIp(),
      );
      await api('post', '/api/portfolio')
        .set('Cookie', access)
        .send({
          username: `monitored-${students}`,
          template: 'signature',
          acceptsTerms: true,
        })
        .expect(201);
      return access;
    }

    async function leaveWhileSending(
      method: string,
      url: string,
      headers: Record<string, string>,
      start: Buffer,
    ): Promise<unknown> {
      const answered = Promise.withResolvers<unknown>();
      const respond = HttpExceptionFilter.respond.bind(HttpExceptionFilter);
      vi.spyOn(HttpExceptionFilter, 'respond').mockImplementation(
        (exception, response) => {
          respond(exception, response);
          answered.resolve(exception);
        },
      );
      const client = openRequest({
        port: (app.getHttpServer().address() as AddressInfo).port,
        method,
        path: url,
        headers: {
          Host: APP_HOST,
          Origin: APP,
          'Content-Length': '100000',
          ...headers,
        },
      });
      client.on('error', () => undefined);
      client.write(start);
      await delay(200);
      client.destroy();
      return answered.promise;
    }

    afterEach(removeStudents);

    it('during an upload creates no event', async () => {
      const access = await createStudent();
      const exception = await leaveWhileSending(
        'PUT',
        '/api/portfolio/avatar',
        { Cookie: access, 'Content-Type': MULTIPART_TYPE },
        partHeader({ name: 'file', filename: 'me.png' }),
      );
      await settle();
      expect(exception).toMatchObject({ status: 400 });
      expect(bugsink.requests).toEqual([]);
    });

    it('while sending a form creates no event', async () => {
      const exception = await leaveWhileSending(
        'POST',
        '/api/reports',
        { 'Content-Type': 'application/json' },
        Buffer.from('{"portfolio":'),
      );
      await settle();
      expect(exception).toMatchObject({ status: 400 });
      expect(bugsink.requests).toEqual([]);
    });
  });

  describe('a new report', () => {
    function expectAlerts(...ids: number[]): void {
      expect(bugsink.events.map(({ tags }) => tags?.report)).toEqual(
        ids.map(String),
      );
    }

    it('sends its number, reason and the admin page, nothing else', async () => {
      await report({ project: 'orbite', reason: 'malware' }).expect(204);
      await settle();
      const [{ id }] = await stored();
      expect(bugsink.events).toEqual([
        {
          event_id: expect.any(String) as string,
          timestamp: expect.any(String) as string,
          platform: 'node',
          level: 'warning',
          environment: 'test',
          release: version,
          logentry: { formatted: `Report #${id}: malware - ${APP}/admin` },
          tags: { report: String(id), reason: 'malware' },
          fingerprint: ['report', String(id)],
        },
      ]);
      expectNothingPrivate();
      for (const name of ['firedrox', 'orbite', 'Orbite']) {
        expect(bugsink.requests[0].body).not.toContain(name);
      }
    });

    it('is alerted once per target that has no open report', async () => {
      await report().expect(204);
      await report().expect(204);
      await report({ project: 'orbite' }).expect(204);
      await report({ project: 'orbite' }).expect(204);
      await settle();
      const [first, , project] = await stored();
      expectAlerts(first.id, project.id);

      await content.database.manager.update(
        Report,
        { status: 'open' },
        { status: 'dismissed', resolvedAt: new Date() },
      );
      await report().expect(204);
      await settle();
      const reports = await stored();
      expectAlerts(first.id, project.id, reports[4].id);
    });

    it('on a portfolio is alerted beside one on a deleted project', async () => {
      await report({ project: 'orbite' }).expect(204);
      await content.database.manager.delete(Project, game.id);
      try {
        await report().expect(204);
        await settle();
        const [project, portfolio] = await stored();
        expectAlerts(project.id, portfolio.id);
      } finally {
        await content.seedAll();
        game = await content.database.manager.findOneByOrFail(Project, {
          slug: 'orbite',
        });
      }
    });

    it('is alerted once when two arrive at the same time', async () => {
      for (const target of [{}, { project: 'orbite' }]) {
        for (let round = 0; round < 5; round += 1) {
          bugsink.requests.length = 0;
          await Promise.all([
            report(target).expect(204),
            report(target).expect(204),
          ]);
          await settle();
          expect(await stored()).toHaveLength(2);
          expect(bugsink.requests).toHaveLength(1);
          await content.database.manager.deleteAll(Report);
        }
      }
    });

    it('alerts nothing when nothing is stored', async () => {
      await report({ portfolio: 'nobody' }).expect(204);
      await report({ project: 'unknown' }).expect(204);
      await settle();
      expect(await stored()).toEqual([]);
      expect(bugsink.requests).toEqual([]);
    });
  });

  describe('when Bugsink is down', () => {
    it.each(['network', 'status', 'silent'] as const)(
      'stores the report without waiting for it: %s',
      async (outage) => {
        bugsink.outage = outage;
        vi.spyOn(Logger.prototype, 'warn').mockReturnValue();
        const started = performance.now();
        await report().expect(204);
        expect(performance.now() - started).toBeLessThan(SEND_TIMEOUT_MS);
        expect(await stored()).toHaveLength(1);
        expect(bugsink.requests).toHaveLength(1);
      },
    );

    it('still answers an unexpected error', async () => {
      bugsink.outage = 'network';
      vi.spyOn(Logger.prototype, 'warn').mockReturnValue();
      vi.spyOn(app.get(PortfoliosService), 'getOwn').mockRejectedValue(
        privateError(),
      );
      const access = await signIn(
        app,
        github,
        profile(6699, 'monitoring-down', 'monitoring-down@example.org'),
        nextIp(),
      );
      const response = await api('get', '/api/portfolio').set('Cookie', access);
      expect(response.status).toBe(500);
      expect(response.body).toEqual({ error: 'Internal server error' });
      await removeStudents();
    });
  });

  describe('when it is off', () => {
    it.each(['', 'http://secret-key@bugsink.test:8000'])(
      'starts and works with the DSN %j, and sends nothing',
      async (bugsinkDsn) => {
        const warn = vi.spyOn(Logger.prototype, 'warn').mockReturnValue();
        const off = await createTestApp({
          origins: {},
          trustProxyHops: 1,
          bugsinkDsn,
        });
        try {
          await report({}, off).expect(204);
          vi.spyOn(off.get(SitePagesService), 'render').mockRejectedValue(
            privateError(),
          );
          await visit('/firedrox', off).expect(500);
          await settle();
          expect(await stored()).toHaveLength(1);
          expect(bugsink.requests).toEqual([]);
          expect(warn.mock.calls).toEqual(
            bugsinkDsn
              ? [['BUGSINK_DSN is not a valid DSN: error tracking is off']]
              : [],
          );
        } finally {
          await off.close();
        }
      },
    );
  });

  it('leaves the content security policies unchanged', async () => {
    const policies = async (target: NestExpressApplication) =>
      (
        await Promise.all([
          visit('/firedrox', target),
          open('/', target),
          api('get', '/api/health', { target }),
        ])
      ).map(({ status, headers }) => {
        expect(status).toBe(200);
        return headers['content-security-policy'].replace(/'nonce-[^']+'/, '');
      });
    expect(await policies(app)).toEqual(await policies(untracked));
  });
});
