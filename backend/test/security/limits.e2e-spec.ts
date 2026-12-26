import { ConsoleLogger, Logger } from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import { format } from 'node:util';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { RATE_LIMITS } from '../../src/common/rate-limits/rate-limits.js';
import {
  openSecurityApp,
  type SecurityApp,
  SITE,
  SITE_HOST,
} from './support/security-app.js';

const NGINX = new URL('../../../frontend/nginx.conf', import.meta.url);

describe('limits of the API', () => {
  let security: SecurityApp;

  beforeAll(async () => {
    security = await openSecurityApp();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  afterAll(() => security.close());

  it('limits the listing of the folders of a repository on its own', async () => {
    const { cookie } = await security.createSite();
    const address = security.nextIp();
    const from = (url: string) =>
      security.api('get', url, { cookie }).set('X-Forwarded-For', address);
    const list = () => from('/api/portfolio/projects/github/1/folders');
    vi.useFakeTimers({ toFake: ['Date'] });
    const statuses: number[] = [];
    for (
      let attempt = 0;
      attempt < RATE_LIMITS.githubFolders.limit;
      attempt += 1
    ) {
      statuses.push((await list()).status);
    }
    expect(statuses).not.toContain(429);
    await list().expect(429);
    await from('/api/auth/me').expect(200);
  });

  it('keeps the address of a limited visitor out of the database and of the server output', async () => {
    const address = '198.51.100.213';
    const message = 'Sent by a visitor about to be limited';
    const { username, portfolioId } = await security.createSite();
    const { cookie } = await security.createAccount({ admin: true });
    const view = (from: string) =>
      security
        .api('post', `/_views/${username}`, { host: SITE_HOST, origin: SITE })
        .set('X-Forwarded-For', from);
    const report = (from: string) =>
      security.api('post', '/api/reports').set('X-Forwarded-For', from).send({
        portfolio: username,
        reason: 'other',
        message,
        turnstileToken: security.turnstile.issue(),
      });
    const stdout: string[] = [];
    const stderr: string[] = [];
    const printed: string[] = [];
    for (const [stream, written] of [
      [process.stdout, stdout],
      [process.stderr, stderr],
    ] as const) {
      vi.spyOn(stream, 'write').mockImplementation((chunk) => {
        written.push(String(chunk));
        return true;
      });
    }
    for (const method of [
      'log',
      'info',
      'warn',
      'error',
      'debug',
      'trace',
    ] as const) {
      vi.spyOn(console, method).mockImplementation((...values: unknown[]) => {
        printed.push(format(...values));
      });
    }
    Logger.overrideLogger(new ConsoleLogger());
    vi.useFakeTimers({ toFake: ['Date'] });

    try {
      await security.database.query(
        'RENAME TABLE daily_views TO daily_views_off',
      );
      try {
        await view(address).expect(204);
      } finally {
        await security.database.query(
          'RENAME TABLE daily_views_off TO daily_views',
        );
      }
      for (let sent = 1; sent < RATE_LIMITS.view.limit; sent += 1) {
        await view(address).expect(204);
      }
      await view(address).expect(429);
      for (let sent = 0; sent < RATE_LIMITS.report.limit; sent += 1) {
        await report(address).expect(204);
      }
      await report(address).expect(429);
      await view(security.nextIp()).expect(204);
      await report(security.nextIp()).expect(204);
      await security
        .api('put', `/api/admin/portfolios/${portfolioId}/suspension`, {
          cookie,
        })
        .set('X-Forwarded-For', address)
        .send({ reason: 'Limited' })
        .expect(200);
    } finally {
      vi.restoreAllMocks();
      Logger.overrideLogger(['error', 'fatal']);
    }

    const state = await security.snapshot();
    expect(state.rows.daily_views).toHaveLength(1);
    expect(
      state.rows.reports.filter((row) => row.includes(message)),
    ).toHaveLength(RATE_LIMITS.report.limit + 1);
    expect(JSON.stringify(state)).not.toContain(address);
    expect(stderr.join('')).toContain('A view could not be recorded');
    expect(stdout.join('')).toContain('Portfolio suspended');
    expect(
      [...stdout, ...stderr, ...printed].filter((line) =>
        line.includes(address),
      ),
    ).toEqual([]);
  });

  it('forwards the visitor address through the dashboard proxy without adding to it', async () => {
    const configuration = await readFile(NGINX, 'utf8');
    expect(configuration).toContain('proxy_pass $backend;');
    expect(configuration).not.toMatch(
      /proxy_set_header\s+X-Forwarded-For|real_ip/i,
    );
  });
});
