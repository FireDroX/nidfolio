import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { DailyView } from '../src/portfolios/entities/daily-view.entity.js';
import {
  Portfolio,
  type PortfolioStatus,
} from '../src/portfolios/entities/portfolio.entity.js';
import { User } from '../src/users/entities/user.entity.js';
import { createTestApp } from './support/create-test-app.js';
import { FakeGithub, profile } from './support/fake-github.js';
import { signIn } from './support/sign-in.js';
import { openTestDatabase } from './support/test-database.js';

const APP = 'http://app.localhost:5173';
const APP_HOST = 'app.localhost:5173';
const SITE = 'http://localhost:3000';
const SITE_HOST = 'localhost:3000';
const VIEWS = '/api/portfolio/views';
const VIEW_SCRIPT =
  /<script type="module" src="\/assets\/platform\/views\.js\?v=\w+"><\/script>/;

interface Student {
  access: string;
  portfolioId: number;
  username: string;
}

describe('views of a portfolio', () => {
  let app: NestExpressApplication;
  let database: DataSource;
  let github: FakeGithub;
  let students = 0;
  let visitors = 0;

  function nextIp(): string {
    visitors += 1;
    return `10.7.${Math.floor(visitors / 250)}.${visitors % 250}`;
  }

  function api(
    method: 'get' | 'post',
    url: string,
    cookie?: string,
    ip = nextIp(),
  ): request.Test {
    const test = request(app.getHttpServer())
      [method](url)
      .set('Host', APP_HOST)
      .set('Origin', APP)
      .set('X-Forwarded-For', ip);
    return cookie ? test.set('Cookie', cookie) : test;
  }

  function open(url: string): request.Test {
    return request(app.getHttpServer()).get(url).set('Host', SITE_HOST);
  }

  function send(
    username: string,
    {
      origin = SITE,
      ip = nextIp(),
    }: { origin?: string | null; ip?: string } = {},
  ): request.Test {
    const test = request(app.getHttpServer())
      .post(`/_views/${username}`)
      .set('Host', SITE_HOST)
      .set('X-Forwarded-For', ip);
    return origin === null ? test : test.set('Origin', origin);
  }

  async function createAccount(): Promise<string> {
    students += 1;
    return signIn(
      app,
      github,
      profile(
        7000 + students,
        `views-${students}`,
        `views-${students}@example.org`,
      ),
      nextIp(),
    );
  }

  async function createStudent(
    status: PortfolioStatus = 'published',
  ): Promise<Student> {
    const access = await createAccount();
    const username = `viewed-${students}`;
    await api('post', '/api/portfolio', access)
      .send({ username, template: 'signature', acceptsTerms: true })
      .expect(201);
    const { id } = await database.manager.findOneByOrFail(Portfolio, {
      username,
    });
    await database.manager.update(Portfolio, id, { status });
    return { access, portfolioId: id, username };
  }

  function rows(): Promise<DailyView[]> {
    return database.manager.find(DailyView);
  }

  function addViews({ portfolioId }: Student, day: string, views: number) {
    return database.manager.insert(DailyView, { portfolioId, day, views });
  }

  function comparable({ status, text, headers }: request.Response) {
    return {
      status,
      text,
      headers: Object.fromEntries(
        Object.entries(headers).filter(
          ([name]) => name !== 'date' && !name.startsWith('x-ratelimit-'),
        ),
      ),
    };
  }

  beforeAll(async () => {
    database = await openTestDatabase();
    app = await createTestApp({ origins: {}, trustProxyHops: 1 });
    await app.listen(0);
  });

  beforeEach(async () => {
    github = new FakeGithub();
    vi.stubGlobal('fetch', github.fetch);
    await database.manager.deleteAll(User);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await database.manager.deleteAll(User);
    await app.close();
    await database.destroy();
  });

  it('counts nothing when pages are only loaded', async () => {
    const { username, portfolioId } = await createStudent();
    await database.manager.update(Portfolio, portfolioId, {
      config: { version: 1, achievements: true },
    });
    for (const url of [
      '',
      '/about',
      '/projects',
      '/contact',
      '/achievements',
    ]) {
      const page = await open(`/${username}${url}`);
      expect(page.status, url).toBe(200);
      expect(page.text, url).toMatch(VIEW_SCRIPT);
    }
    expect((await open(`/_views/${username}`)).status).toBe(404);
    await expect(rows()).resolves.toEqual([]);
  });

  it('serves the script without widening the policy of the pages', async () => {
    const { username } = await createStudent();
    const page = await open(`/${username}`);
    const [, source] = /src="(\/assets\/platform\/views\.js[^"]*)"/.exec(
      page.text,
    )!;
    const script = await open(source);
    expect(script.status).toBe(200);
    expect(script.headers['content-type']).toMatch(/javascript/);
    const policy = page.headers['content-security-policy'];
    expect(policy).toContain("script-src 'self';");
    expect(policy).toContain("connect-src 'self';");
  });

  it('leaves the home page, the 404 and a private preview without the script', async () => {
    const { username, access } = await createStudent();
    const preview = await api('post', '/api/portfolio/preview', access)
      .send({})
      .expect(201);
    const { pathname } = new URL((preview.body as { url: string }).url);
    for (const [url, status] of [
      ['/', 200],
      ['/nobody', 404],
      [`/${username}/nowhere`, 404],
      [pathname, 200],
      [`${pathname}/about`, 200],
    ] as const) {
      const page = await open(url);
      expect(page.status, url).toBe(status);
      expect(page.text, url).not.toContain('views.js');
    }
  });

  it('counts a view under the current day', async () => {
    const { username, portfolioId } = await createStudent();
    const before = new Date().toISOString().slice(0, 10);
    const response = await send(username);
    const after = new Date().toISOString().slice(0, 10);
    expect(response.status).toBe(204);
    expect(response.text).toBe('');
    expect(response.headers['cache-control']).toBe('no-store');
    const [row, ...others] = await rows();
    expect(others).toEqual([]);
    expect(row).toMatchObject({ portfolioId, views: 1 });
    expect([before, after]).toContain(row.day);
  });

  it('loses no view sent at the same time, in a single row', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-10T12:00:00Z'));
    const { username, portfolioId } = await createStudent();
    for (const total of [60, 120]) {
      const responses = await Promise.all(
        Array.from({ length: 60 }, () => send(username)),
      );
      expect(new Set(responses.map(({ status }) => status))).toEqual(
        new Set([204]),
      );
      await expect(rows()).resolves.toEqual([
        { portfolioId, day: '2026-03-10', views: total },
      ]);
    }
  });

  it('answers the same and counts nothing when there is nothing to count', async () => {
    const published = await createStudent();
    const draft = await createStudent('draft');
    const suspended = await createStudent('suspended');
    const reserved = await createStudent();
    await database.manager.update(Portfolio, reserved.portfolioId, {
      username: 'admin',
    });

    const expected = comparable(await send(published.username));
    expect(expected.status).toBe(204);
    await database.manager.deleteAll(DailyView);

    for (const username of [
      draft.username,
      suspended.username,
      'nobody',
      'admin',
      published.username.toUpperCase(),
      `${published.username}%20`,
      'a'.repeat(200),
    ]) {
      expect(comparable(await send(username)), username).toEqual(expected);
    }
    await expect(rows()).resolves.toEqual([]);
  });

  it.each([
    ['another site', 'https://evil.example'],
    ['the application', APP],
    ['a sibling subdomain', 'http://a.localhost:3000'],
    ['an opaque origin', 'null'],
    ['no origin', null],
  ])('refuses a request from %s', async (_, origin) => {
    const { username } = await createStudent();
    const response = await send(username, { origin });
    expect(response.status).toBe(403);
    expect(response.headers['cache-control']).toBe('no-store');
    await expect(rows()).resolves.toEqual([]);
  });

  it('does not give a new quota to a forged address', async () => {
    const { username } = await createStudent();
    const visitor = '203.0.113.61';
    for (let sent = 0; sent < 120; sent++) {
      await send(username, { ip: `198.51.100.${sent}, ${visitor}` }).expect(
        204,
      );
    }
    await send(username, { ip: `198.51.100.120, ${visitor}` }).expect(429);
    await send(username, { ip: visitor }).expect(429);
    await expect(rows()).resolves.toMatchObject([{ views: 120 }]);
  });

  it('allows 120 views a minute per address, apart from the API', async () => {
    const { username } = await createStudent();
    const ip = '203.0.113.60';
    for (let sent = 0; sent < 120; sent++) {
      await send(username, { ip }).expect(204);
    }
    const beyond = await send(username, { ip });
    expect(beyond.status).toBe(429);
    expect(beyond.body).toEqual({ error: 'Too many requests' });
    await expect(rows()).resolves.toMatchObject([{ views: 120 }]);
    const health = await api('get', '/api/health', undefined, ip);
    expect(health.status).toBe(200);
    expect(health.headers['x-ratelimit-remaining']).toBe('299');
    expect((await open(`/${username}`).set('X-Forwarded-For', ip)).status).toBe(
      200,
    );
  });

  it('keeps answering and shows the pages when views cannot be written', async () => {
    const { username } = await createStudent();
    const log = vi.spyOn(Logger.prototype, 'error').mockReturnValue();
    await database.query('RENAME TABLE daily_views TO daily_views_off');
    try {
      const response = await send(username);
      expect(response.status).toBe(204);
      expect(response.text).toBe('');
      expect((await open(`/${username}`)).status).toBe(200);
    } finally {
      await database.query('RENAME TABLE daily_views_off TO daily_views');
    }
    expect(log.mock.calls).toEqual([
      ['A view could not be recorded: ER_NO_SUCH_TABLE'],
    ]);
  });

  it('stores and logs nothing about the visitor', async () => {
    const { username } = await createStudent();
    const written: string[] = [];
    const capture = (...values: unknown[]) => {
      written.push(values.map(String).join(' '));
      return true;
    };
    for (const stream of [process.stdout, process.stderr]) {
      vi.spyOn(stream, 'write').mockImplementation(capture);
    }
    for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      vi.spyOn(console, method).mockImplementation(capture);
    }
    for (const method of ['log', 'warn', 'error', 'debug'] as const) {
      vi.spyOn(Logger.prototype, method).mockImplementation(capture);
    }
    const visit = (name: string) =>
      send(name, { ip: '198.51.100.77' })
        .set('User-Agent', 'SecretBrowser/9.9')
        .set('Cookie', 'visitor=secret-visitor');

    await visit(username).expect(204);
    await visit(username).set('Origin', 'https://evil.example').expect(403);
    await database.query('RENAME TABLE daily_views TO daily_views_off');
    try {
      await visit(username).expect(204);
    } finally {
      await database.query('RENAME TABLE daily_views_off TO daily_views');
    }

    const stored = await database.query<object[]>('SELECT * FROM daily_views');
    vi.restoreAllMocks();
    expect(stored.map((row) => Object.keys(row))).toEqual([
      ['portfolio_id', 'day', 'views'],
    ]);
    expect(written.join('\n')).toContain('A view could not be recorded');
    expect(written.join('\n')).not.toMatch(
      /198\.51\.100\.77|SecretBrowser|secret-visitor/,
    );
  });

  describe('on the dashboard', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-03-15T12:00:00Z'));
    });

    it('totals the last 30 days of the own portfolio only', async () => {
      const ada = await createStudent();
      const grace = await createStudent('draft');
      await addViews(ada, '2026-03-15', 3);
      await addViews(ada, '2026-02-14', 4);
      await addViews(ada, '2026-02-13', 100);
      await addViews(grace, '2026-03-15', 1000);

      const response = await api('get', VIEWS, ada.access);
      expect(response.status).toBe(200);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.body).toEqual({ days: 30, total: 7 });
      const other = await api(
        'get',
        `${VIEWS}?portfolioId=${ada.portfolioId}&username=${ada.username}`,
        grace.access,
      );
      expect(other.body).toEqual({ days: 30, total: 1000 });
    });

    it('gives zero without any view', async () => {
      const { access } = await createStudent();
      const response = await api('get', VIEWS, access);
      expect(response.body).toEqual({ days: 30, total: 0 });
    });

    it('requires a session and a portfolio', async () => {
      for (const cookie of [undefined, 'accessToken=forged']) {
        expect((await api('get', VIEWS, cookie)).status).toBe(401);
      }
      const access = await createAccount();
      expect((await api('get', VIEWS, access)).status).toBe(404);
    });
  });
});
