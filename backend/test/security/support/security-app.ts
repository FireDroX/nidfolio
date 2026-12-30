import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { FeedbackMessage } from '../../../src/feedback/entities/feedback-message.entity.js';
import { Link } from '../../../src/portfolios/entities/link.entity.js';
import { PathStep } from '../../../src/portfolios/entities/path-step.entity.js';
import { Portfolio } from '../../../src/portfolios/entities/portfolio.entity.js';
import { Skill } from '../../../src/portfolios/entities/skill.entity.js';
import { Project } from '../../../src/projects/entities/project.entity.js';
import { createPublicId } from '../../../src/projects/public-id.js';
import { Report } from '../../../src/reports/entities/report.entity.js';
import { TURNSTILE_VERIFY_URL } from '../../../src/reports/services/turnstile.service.js';
import type { RateLimits } from '../../../src/common/rate-limits/rate-limits.js';
import type { Origins } from '../../../src/origins/origins.interface.js';
import { User } from '../../../src/users/entities/user.entity.js';
import { createTestApp } from '../../support/create-test-app.js';
import { FakeGithub, profile } from '../../support/fake-github.js';
import { FakeTurnstile } from '../../support/fake-turnstile.js';
import { FakeWorkersAi } from '../../support/fake-workers-ai.js';
import { picture } from '../../support/images.js';
import { openSession } from '../../support/sign-in.js';
import { openTestDatabase } from '../../support/test-database.js';
import { openTestStorage } from '../../support/test-storage.js';

export const APP = 'http://app.localhost:5173';
export const APP_HOST = 'app.localhost:5173';
export const SITE = 'http://localhost:3000';
export const SITE_HOST = 'localhost:3000';
export const PREVIEW = '/api/portfolio/preview';

export function projectHost(publicId: string): string {
  return `${publicId}.projects.localhost:3000`;
}

export type Method = 'get' | 'post' | 'put' | 'patch' | 'delete' | 'options';

export interface Account {
  id: number;
  githubId: number;
  cookie: string;
}

export interface Site extends Account {
  portfolioId: number;
  username: string;
  game: string;
  linked: string;
  pathSteps: number[];
  skills: number[];
  reportId: number;
  feedbackId: number;
}

export interface Snapshot {
  rows: Record<string, string[]>;
  files: string[];
}

export interface NewAccount {
  admin?: boolean;
  login?: string;
  email?: string;
}

export interface RequestOptions {
  cookie?: string;
  origin?: string | null;
  host?: string;
}

type Row = Record<string, unknown>;

export async function openSecurityApp(
  origins: Partial<Origins> = {},
  rateLimits: Partial<RateLimits> = {},
) {
  const database = await openTestDatabase();
  const storage = await openTestStorage();
  const app: NestExpressApplication = await createTestApp({
    origins,
    trustProxyHops: 1,
    rateLimits,
    workersAi: true,
  });
  const application = origins.app ?? new URL(APP);
  const siteHost = origins.site?.host ?? SITE_HOST;
  await app.listen(0);
  const github = new FakeGithub();
  const turnstile = new FakeTurnstile();
  const workersAi = new FakeWorkersAi();
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    if (url === workersAi.url) {
      return workersAi.fetch(url, init);
    }
    return url === TURNSTILE_VERIFY_URL
      ? turnstile.fetch(init)
      : github.fetch(url, init);
  });
  let accounts = 0;
  let visitors = 0;

  function nextIp(): string {
    visitors += 1;
    return `10.59.${Math.floor(visitors / 250)}.${visitors % 250}`;
  }

  function api(
    method: Method,
    url: string,
    {
      cookie,
      origin = application.origin,
      host = application.host,
    }: RequestOptions = {},
  ): request.Test {
    const test = request(app.getHttpServer())
      [method](url)
      .set('Host', host)
      .set('X-Forwarded-For', nextIp());
    if (origin !== null) {
      void test.set('Origin', origin);
    }
    return cookie ? test.set('Cookie', cookie) : test;
  }

  function open(url: string, host = siteHost): request.Test {
    return api('get', url, { host, origin: null });
  }

  async function createAccount({
    admin = false,
    login,
    email,
  }: NewAccount = {}): Promise<Account> {
    accounts += 1;
    const githubId = 5900 + accounts;
    const address = email ?? `security-${accounts}@example.org`;
    const { access, refresh } = await openSession(
      app,
      github,
      profile(githubId, login ?? `security-${accounts}`, address),
      nextIp(),
    );
    const { id } = await database.manager.findOneByOrFail(User, {
      email: address,
    });
    if (admin) {
      await database.manager.update(User, id, { role: 'admin' });
    }
    return { id, githubId, cookie: `${access}; ${refresh}` };
  }

  async function createSite(identity: NewAccount = {}): Promise<Site> {
    const account = await createAccount(identity);
    const { cookie } = account;
    const username = `secured-${account.githubId}`;
    await api('post', '/api/portfolio', { cookie })
      .send({ username, template: 'signature', acceptsTerms: true })
      .expect(201);
    const { id: portfolioId } = await database.manager.findOneByOrFail(
      Portfolio,
      { userId: account.id },
    );
    const avatarKey = `portfolios/${portfolioId}/avatar-0a1b2c3d4e5f.png`;
    await storage.upload(avatarKey, await picture('png'), 'image/png');
    await database.manager.update(Portfolio, portfolioId, {
      avatarKey,
      headline: { fr: 'Développeuse', en: 'Developer' },
      lookingFor: 'job',
      config: { version: 1, achievements: true },
    });
    const game = createPublicId();
    const linked = createPublicId();
    const folder = `portfolios/${portfolioId}/projects/${game}`;
    const imageKey = `${folder}/image-0a1b2c3d4e5f.webp`;
    const bundleKey = `${folder}/bundle-0a1b2c3d4e5f`;
    await storage.upload(imageKey, await picture('webp'), 'image/webp');
    await storage.upload(
      `${bundleKey}/index.html`,
      Buffer.from(`<!doctype html><title>${username}</title>`),
      'text/html; charset=utf-8',
    );
    await storage.upload(
      `${bundleKey}/game.js`,
      Buffer.from(`const owner = '${username}';`),
      'text/javascript; charset=utf-8',
    );
    const shared = {
      portfolioId,
      description: { fr: 'Jeu', en: 'Game' },
      stack: [],
      contributors: [],
      published: true,
      featured: true,
    };
    await database.manager.insert(Project, {
      ...shared,
      publicId: game,
      slug: 'game',
      source: 'static',
      name: `${username} game`,
      demoUrl: 'https://example.com/game',
      imageKey,
      bundleKey,
      position: 0,
    });
    await database.manager.insert(Project, {
      ...shared,
      publicId: linked,
      slug: 'linked',
      source: 'link',
      name: `${username} linked`,
      demoUrl: 'https://example.com/linked',
      position: 1,
    });
    const pathSteps: number[] = [];
    const skills: number[] = [];
    for (const [position, name] of ['First', 'Second'].entries()) {
      const step = await database.manager.insert(PathStep, {
        portfolioId,
        kind: 'education',
        title: { fr: name },
        place: 'Paris',
        stack: [],
        position,
      });
      const skill = await database.manager.insert(Skill, {
        portfolioId,
        category: 'Web',
        name,
        position,
      });
      pathSteps.push((step.identifiers[0] as { id: number }).id);
      skills.push((skill.identifiers[0] as { id: number }).id);
    }
    await database.manager.insert(Link, {
      portfolioId,
      kind: 'website',
      label: 'Site',
      url: 'https://example.com',
      position: 0,
    });
    const report = await database.manager.insert(Report, {
      portfolioId,
      portfolioUsername: username,
      reason: 'other',
      message: 'Looks wrong',
    });
    const feedback = await database.manager.insert(FeedbackMessage, {
      userId: account.id,
      page: '/projects',
      message: 'Stuck here',
    });
    await api('put', '/api/portfolio/publication', { cookie }).expect(200);
    return {
      ...account,
      portfolioId,
      username,
      game,
      linked,
      pathSteps,
      skills,
      reportId: (report.identifiers[0] as { id: number }).id,
      feedbackId: (feedback.identifiers[0] as { id: number }).id,
    };
  }

  async function createPreview(
    { cookie }: Account,
    appearance: object = {},
  ): Promise<string> {
    const response = await api('post', PREVIEW, { cookie })
      .send(appearance)
      .expect(201);
    return new URL((response.body as { url: string }).url).pathname;
  }

  async function playerId(previewBase: string): Promise<string> {
    const { text } = await open(`${previewBase}/projects/game`).expect(200);
    const frame =
      /data-src="http:\/\/([a-z0-9]{16})\.projects\.localhost:3000\//;
    return frame.exec(text)![1];
  }

  async function readState(
    keeps: (table: string, row: Row) => boolean,
    prefix: string | null,
  ): Promise<Snapshot> {
    const tables = await Promise.all(
      database.entityMetadatas.map(async ({ tableName }) => {
        const rows: Row[] = await database.query(
          `SELECT * FROM \`${tableName}\``,
        );
        const kept = rows.filter((row) => keeps(tableName, row));
        return [tableName, kept.map((row) => JSON.stringify(row)).sort()];
      }),
    );
    return {
      rows: Object.fromEntries(tables) as Snapshot['rows'],
      files: prefix === null ? [] : (await storage.listKeys(prefix)).sort(),
    };
  }

  function snapshot(): Promise<Snapshot> {
    return readState(() => true, '');
  }

  function snapshotOf({
    id,
    portfolioId,
  }: Account & { portfolioId?: number }): Promise<Snapshot> {
    const own = portfolioId !== undefined;
    return readState(
      (table, row) =>
        table === 'users'
          ? row.id === id
          : row.user_id === id || (own && row.portfolio_id === portfolioId),
      own ? `portfolios/${portfolioId}/` : null,
    );
  }

  async function reset(): Promise<void> {
    await database.manager.deleteAll(Report);
    await database.manager.deleteAll(User);
    await storage.deleteMany(await storage.listKeys('portfolios/'));
  }

  async function close(): Promise<void> {
    await reset();
    vi.unstubAllGlobals();
    await app.close();
    await database.destroy();
  }

  await reset();

  return {
    app,
    database,
    github,
    turnstile,
    nextIp,
    api,
    open,
    createAccount,
    createSite,
    createPreview,
    playerId,
    snapshot,
    snapshotOf,
    reset,
    close,
  };
}

export type SecurityApp = Awaited<ReturnType<typeof openSecurityApp>>;
