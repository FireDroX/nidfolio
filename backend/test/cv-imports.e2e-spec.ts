import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { CvImportDay } from '../src/cv-imports/entities/cv-import-day.entity.js';
import { CvImport } from '../src/cv-imports/entities/cv-import.entity.js';
import type { CvImportRepository } from '../src/cv-imports/persistence/cv-import.repository.js';
import { CvImportPurgeService } from '../src/cv-imports/services/cv-import-purge.service.js';
import { Link } from '../src/portfolios/entities/link.entity.js';
import { PathStep } from '../src/portfolios/entities/path-step.entity.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { Skill } from '../src/portfolios/entities/skill.entity.js';
import { Project } from '../src/projects/entities/project.entity.js';
import { User } from '../src/users/entities/user.entity.js';
import { CVS } from './fixtures/cvs.js';
import { createTestApp } from './support/create-test-app.js';
import { FakeGithub, profile } from './support/fake-github.js';
import {
  FAKE_WORKERS_AI,
  FAKE_WORKERS_AI_NEURONS,
  FakeWorkersAi,
} from './support/fake-workers-ai.js';
import { column, pdf } from './support/pdf.js';
import { signIn } from './support/sign-in.js';
import { openTestDatabase } from './support/test-database.js';

const APP = 'http://app.localhost:5173';
const APP_HOST = 'app.localhost:5173';
const CV_IMPORTS = '/api/cv-imports';
const AI_USAGE = '/api/admin/ai-usage';
const PROPOSAL = '/api/cv-imports/proposal';
const HOUR_MS = 60 * 60 * 1000;
const NOW = new Date(Math.floor(Date.now() / 1000) * 1000);
const TODAY = NOW.toISOString().slice(0, 10);
const YESTERDAY = new Date(NOW.getTime() - 24 * HOUR_MS)
  .toISOString()
  .slice(0, 10);
const DOCUMENT = pdf([{ lines: column(40, CVS[0].text.split('\n')) }]);
const QUOTA_REACHED = {
  error:
    'Example is a student product with a very small budget. The AI quota is reached for today: try again tomorrow, or fill in your portfolio by hand',
  code: 'cv_import_quota_reached',
};
const UNAVAILABLE = {
  error: 'CV analysis unavailable',
  code: 'cv_analysis_unavailable',
};

interface Student {
  id: number;
  email: string;
  access: string;
}

interface Upload {
  access?: string;
  consent?: string | null;
  document?: Buffer;
  target?: NestExpressApplication;
}

describe('CV imports', () => {
  let app: NestExpressApplication;
  let database: DataSource;
  let github: FakeGithub;
  let workersAi: FakeWorkersAi;
  let beforeAnswer: () => Promise<unknown>;
  let students = 0;
  let visitors = 0;

  function nextIp(): string {
    visitors += 1;
    return `10.77.${Math.floor(visitors / 250)}.${visitors % 250}`;
  }

  function api(
    method: 'get' | 'post' | 'delete',
    url: string,
    access?: string,
    target = app,
  ): request.Test {
    const test = request(target.getHttpServer())
      [method](url)
      .set('Host', APP_HOST)
      .set('Origin', APP)
      .set('X-Forwarded-For', nextIp());
    return access ? test.set('Cookie', access) : test;
  }

  function upload({
    access,
    consent = 'true',
    document = DOCUMENT,
    target,
  }: Upload): request.Test {
    const test = api('post', CV_IMPORTS, access, target).attach(
      'file',
      document,
      'cv.pdf',
    );
    return consent === null ? test : test.field('consent', consent);
  }

  async function createStudent(): Promise<Student> {
    students += 1;
    const email = `cv-spec-${students}@example.org`;
    const access = await signIn(
      app,
      github,
      profile(7700 + students, `cv-spec-${students}`, email),
      nextIp(),
    );
    const { id } = await database.manager.findOneByOrFail(User, { email });
    return { id, email, access };
  }

  function findImport({ id }: Student): Promise<CvImport | null> {
    return database.manager.findOneBy(CvImport, { userId: id });
  }

  async function day(date = TODAY): Promise<CvImportDay | null> {
    return database.manager.findOneBy(CvImportDay, { day: date });
  }

  function setDay(date: string, calls: number): Promise<unknown> {
    return database.manager.insert(CvImportDay, { day: date, calls });
  }

  function moveLastCall({ id }: Student, elapsedMs: number): Promise<unknown> {
    return database.manager.update(CvImport, id, {
      lastCallAt: new Date(NOW.getTime() - elapsedMs),
    });
  }

  async function portfolioContent(): Promise<unknown[]> {
    return Promise.all(
      [Portfolio, Link, PathStep, Skill, Project].map((entity) =>
        database.manager.find(entity),
      ),
    );
  }

  async function empty(): Promise<void> {
    await database.manager.deleteAll(User);
    await database.manager.deleteAll(CvImportDay);
  }

  beforeAll(async () => {
    database = await openTestDatabase();
    app = await createTestApp({
      origins: {},
      trustProxyHops: 1,
      workersAi: true,
    });
    await app.listen(0);
  });

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    github = new FakeGithub();
    workersAi = new FakeWorkersAi();
    workersAi.answer = CVS[0].answer;
    beforeAnswer = () => Promise.resolve();
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      if (url !== workersAi.url) {
        return github.fetch(url, init);
      }
      await beforeAnswer();
      return workersAi.fetch(url, init);
    });
    await empty();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await empty();
    await app.close();
    await database.destroy();
  });

  it('says that it is available, with the model and nothing else', async () => {
    const { access } = await createStudent();
    const response = await api('get', CV_IMPORTS, access).expect(200);
    expect(response.body).toEqual({
      available: true,
      model: FAKE_WORKERS_AI.CLOUDFLARE_AI_MODEL,
    });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('requires a session, and sends nothing without one', async () => {
    await api('get', CV_IMPORTS).expect(401);
    for (const access of [undefined, 'accessToken=forged']) {
      await upload({ access }).expect(401);
    }
    expect(workersAi.requests).toEqual([]);
    expect(await day()).toBeNull();
  });

  it.each([
    ['no consent', null, 'Missing field'],
    ['a consent of false', 'false', 'Invalid field'],
    ['an empty consent', '', 'Invalid field'],
  ])('sends and records nothing with %s', async (_, consent, error) => {
    const student = await createStudent();
    const response = await upload({ access: student.access, consent });
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error, field: 'consent' });
    expect(workersAi.requests).toEqual([]);
    expect(await findImport(student)).toBeNull();
    expect(await day()).toBeNull();
  });

  it('stores a proposal for 24 hours and leaves the portfolio unchanged', async () => {
    const student = await createStudent();
    await api('post', '/api/portfolio', student.access)
      .send({
        username: 'cv-spec-owner',
        template: 'signature',
        acceptsTerms: true,
      })
      .expect(201);
    const before = await portfolioContent();

    const response = await upload({ access: student.access });

    expect(response.status, JSON.stringify(response.body)).toBe(201);
    expect(response.headers['cache-control']).toBe('no-store');
    const { proposal, expiresAt } = response.body as {
      proposal: object;
      expiresAt: string;
    };
    expect(expiresAt).toBe(
      new Date(NOW.getTime() + 24 * HOUR_MS).toISOString(),
    );
    expect(proposal).toHaveProperty('profile');
    expect(await findImport(student)).toEqual({
      userId: student.id,
      lastCallAt: NOW,
      proposal,
      expiresAt: new Date(expiresAt),
    });
    expect(await day()).toEqual({
      day: TODAY,
      calls: 1,
      neurons: FAKE_WORKERS_AI_NEURONS,
    });
    expect(workersAi.requests).toHaveLength(1);
    expect(await portfolioContent()).toEqual(before);
  });

  it('returns the pending proposal to its account only, without a new call', async () => {
    const student = await createStudent();
    const other = await createStudent();
    await api('get', PROPOSAL).expect(401);
    const imported = await upload({ access: student.access }).expect(201);

    const read = await api('get', PROPOSAL, student.access).expect(200);

    expect(read.headers['cache-control']).toBe('no-store');
    expect(read.body).toEqual(imported.body);
    expect(workersAi.requests).toHaveLength(1);
    expect(await day()).toMatchObject({ calls: 1 });
    const theirs = await api('get', PROPOSAL, other.access).expect(200);
    expect(theirs.body).toEqual({ proposal: null, expiresAt: null });
  });

  it('says that a proposal expired, without giving its content', async () => {
    const student = await createStudent();
    await upload({ access: student.access }).expect(201);
    await database.manager.update(CvImport, student.id, { expiresAt: NOW });

    const read = await api('get', PROPOSAL, student.access).expect(200);

    expect(read.body).toEqual({ proposal: null, expiresAt: NOW.toISOString() });
  });

  it('does not count a refused PDF', async () => {
    const student = await createStudent();
    const refused = await upload({
      access: student.access,
      document: Buffer.from('not a PDF'),
    });
    expect(refused.status).toBe(400);
    expect(refused.body).toMatchObject({ code: 'unreadable_cv' });
    expect(await findImport(student)).toBeNull();
    expect(await day()).toBeNull();
    await upload({ access: student.access }).expect(201);
    expect(await day()).toMatchObject({ calls: 1 });
  });

  it('takes one import per hour, and says when to retry', async () => {
    const student = await createStudent();
    await upload({ access: student.access }).expect(201);

    const refused = await upload({ access: student.access });
    expect(refused.status).toBe(429);
    expect(refused.body).toEqual({
      error: 'Only one CV import per hour, try again later',
      code: 'cv_import_hourly_limit',
    });
    expect(refused.headers['retry-after']).toBe('3600');

    await moveLastCall(student, HOUR_MS - 90_000);
    const later = await upload({ access: student.access });
    expect(later.headers['retry-after']).toBe('90');
    expect(await day()).toMatchObject({ calls: 1 });

    await moveLastCall(student, HOUR_MS);
    await upload({ access: student.access }).expect(201);
    expect(workersAi.requests).toHaveLength(2);
    expect(await day()).toMatchObject({ calls: 2 });
  });

  it('keeps the limit of the hour after a restart', async () => {
    const student = await createStudent();
    await upload({ access: student.access }).expect(201);
    const restarted = await createTestApp({
      origins: {},
      trustProxyHops: 1,
      workersAi: true,
    });
    await restarted.listen(0);
    try {
      const refused = await upload({
        access: student.access,
        target: restarted,
      });
      expect(refused.status).toBe(429);
      expect(refused.body).toMatchObject({ code: 'cv_import_hourly_limit' });
    } finally {
      await restarted.close();
    }
    expect(workersAi.requests).toHaveLength(1);
  });

  it('takes 100 calls a day, whatever was done the day before', async () => {
    const [first, second] = [await createStudent(), await createStudent()];
    await setDay(YESTERDAY, 100);
    await setDay(TODAY, 99);
    await upload({ access: first.access }).expect(201);

    const refused = await upload({ access: second.access });
    expect(refused.status).toBe(503);
    expect(refused.body).toEqual(QUOTA_REACHED);
    expect(workersAi.requests).toHaveLength(1);
    expect(await day()).toMatchObject({ calls: 100 });
    expect(await findImport(second)).toBeNull();
  });

  it.each([
    ['its allocation used up', { status: 429, code: 3036 }, QUOTA_REACHED],
    ['no capacity', { status: 429, code: 3040 }, UNAVAILABLE],
    ['an outage', { status: 500 }, UNAVAILABLE],
  ])(
    'counts a call that Cloudflare refuses for %s, keeping the previous proposal',
    async (_, outage, body) => {
      vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      const student = await createStudent();
      await upload({ access: student.access }).expect(201);
      const previous = await findImport(student);
      await moveLastCall(student, HOUR_MS);
      workersAi.outage = outage;

      const response = await upload({ access: student.access });

      expect(response.status).toBe(503);
      expect(response.body).toEqual(body);
      expect(await day()).toMatchObject({
        calls: 2,
        neurons: FAKE_WORKERS_AI_NEURONS,
      });
      expect(await findImport(student)).toEqual(previous);
      const again = await upload({ access: student.access });
      expect(again.body).toMatchObject({ code: 'cv_import_hourly_limit' });
    },
  );

  it('records the neurons of an unusable answer', async () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const student = await createStudent();
    workersAi.answer = 'not a proposal';
    const response = await upload({ access: student.access });
    expect(response.body).toEqual(UNAVAILABLE);
    expect(await day()).toEqual({
      day: TODAY,
      calls: 1,
      neurons: FAKE_WORKERS_AI_NEURONS,
    });
    expect((await findImport(student))?.proposal).toBeNull();
  });

  it('never goes over the calls of the day with accounts sending together', async () => {
    const group: Student[] = [];
    for (let index = 0; index < 5; index++) {
      group.push(await createStudent());
    }
    await setDay(TODAY, 99);
    vi.spyOn(
      app.get<CvImportRepository>('CvImportsRepository'),
      'findUsage',
    ).mockResolvedValue({ lastCallAt: null, callsOfTheDay: 0 });

    const responses = await Promise.all(
      group.map(({ access }) => upload({ access })),
    );

    expect(responses.map(({ status }) => status).sort()).toEqual([
      201, 503, 503, 503, 503,
    ]);
    expect(workersAi.requests).toHaveLength(1);
    expect(await day()).toMatchObject({ calls: 100 });
    expect(await database.manager.count(CvImport)).toBe(1);
  });

  it('counts every call of accounts that start the day together', async () => {
    const group: Student[] = [];
    for (let index = 0; index < 5; index++) {
      group.push(await createStudent());
    }
    const responses = await Promise.all(
      group.map(({ access }) => upload({ access })),
    );
    expect(responses.map(({ status }) => status)).toEqual(
      Array<number>(5).fill(201),
    );
    expect(await day()).toEqual({
      day: TODAY,
      calls: 5,
      neurons: 5 * FAKE_WORKERS_AI_NEURONS,
    });
  });

  it('sends one request for two imports of an account sent together', async () => {
    const { access } = await createStudent();
    const responses = await Promise.all([
      upload({ access }),
      upload({ access }),
    ]);
    const [accepted, refused] = responses
      .map(({ status }) => status)
      .sort((first, second) => first - second);
    expect(accepted).toBe(201);
    expect([409, 429]).toContain(refused);
    expect(workersAi.requests).toHaveLength(1);
    expect(await day()).toMatchObject({ calls: 1 });
  });

  it('erases the proposal with the account and keeps the totals of the day', async () => {
    const student = await createStudent();
    await upload({ access: student.access }).expect(201);
    await api('delete', '/api/account', student.access)
      .send({ confirmation: student.email })
      .expect(204);
    expect(await database.manager.count(CvImport)).toBe(0);
    expect(await day()).toEqual({
      day: TODAY,
      calls: 1,
      neurons: FAKE_WORKERS_AI_NEURONS,
    });
  });

  it('asks to sign in again when the account goes away during the call, keeping its cost', async () => {
    const student = await createStudent();
    beforeAnswer = () => database.manager.delete(User, student.id);
    await upload({ access: student.access }).expect(401);
    expect(await database.manager.count(CvImport)).toBe(0);
    expect(await day()).toEqual({
      day: TODAY,
      calls: 1,
      neurons: FAKE_WORKERS_AI_NEURONS,
    });
  });

  it('sends nothing for an account that goes away while its file is received', async () => {
    const student = await createStudent();
    vi.spyOn(
      app.get<CvImportRepository>('CvImportsRepository'),
      'findUsage',
    ).mockImplementation(async () => {
      await database.manager.delete(User, student.id);
      return { lastCallAt: null, callsOfTheDay: 0 };
    });
    await upload({ access: student.access }).expect(401);
    expect(workersAi.requests).toEqual([]);
    expect(await day()).toBeNull();
  });

  it('purges what blocks nothing and holds no live proposal', async () => {
    const group: Student[] = [];
    for (let index = 0; index < 4; index++) {
      group.push(await createStudent());
    }
    const [bare, expired, live, recent] = group;
    const ago = (ms: number) => new Date(NOW.getTime() - ms);
    const proposal = { toReview: [] } as unknown as CvImport['proposal'];
    for (const row of [
      { userId: bare.id, lastCallAt: ago(HOUR_MS) },
      {
        userId: expired.id,
        lastCallAt: ago(25 * HOUR_MS),
        proposal,
        expiresAt: ago(HOUR_MS),
      },
      {
        userId: live.id,
        lastCallAt: ago(2 * HOUR_MS),
        proposal,
        expiresAt: ago(-22 * HOUR_MS),
      },
      { userId: recent.id, lastCallAt: ago(HOUR_MS - 1000) },
    ]) {
      await database.manager.insert(CvImport, row as CvImport);
    }
    await setDay(YESTERDAY, 3);
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    await app.get(CvImportPurgeService).run();

    const kept = await database.manager.find(CvImport, {
      order: { userId: 'ASC' },
    });
    expect(kept.map(({ userId }) => userId)).toEqual([live.id, recent.id]);
    expect(await day(YESTERDAY)).toMatchObject({ calls: 3 });
  });

  describe('AI usage of the administration', () => {
    async function createAdmin(): Promise<Student> {
      const student = await createStudent();
      await database.manager.update(User, student.id, { role: 'admin' });
      return student;
    }

    async function usage(admin: Student): Promise<unknown> {
      const response = await api('get', AI_USAGE, admin.access).expect(200);
      expect(response.headers['cache-control']).toBe('no-store');
      return response.body;
    }

    function figures(imports: number, neurons: number): unknown {
      return {
        usage: { imports, maxImports: 100, neurons, maxNeurons: 10_000 },
      };
    }

    async function importTwice(): Promise<Student> {
      vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      const [succeeding, failing] = [
        await createStudent(),
        await createStudent(),
      ];
      await upload({ access: succeeding.access }).expect(201);
      workersAi.answer = 'not a proposal';
      await upload({ access: failing.access }).expect(503);
      return succeeding;
    }

    it('gives zeros and the limits before any import', async () => {
      expect(await usage(await createAdmin())).toEqual(figures(0, 0));
    });

    it('counts the imports that succeed and those that fail, with their neurons', async () => {
      const admin = await createAdmin();
      await importTwice();
      expect(await usage(admin)).toEqual(
        figures(2, 2 * FAKE_WORKERS_AI_NEURONS),
      );
    });

    it('keeps the totals when an account that imported is deleted', async () => {
      const admin = await createAdmin();
      const student = await importTwice();
      const before = await usage(admin);

      await api('delete', '/api/account', student.access)
        .send({ confirmation: student.email })
        .expect(204);

      expect(await usage(admin)).toEqual(before);
      expect(before).toEqual(figures(2, 2 * FAKE_WORKERS_AI_NEURONS));
    });

    it('starts again from zero at 00:00 UTC, keeping the previous day', async () => {
      const midnight = new Date(TODAY).getTime() + 24 * HOUR_MS;
      await setDay(TODAY, 7);
      vi.setSystemTime(midnight - 1);
      const admin = await createAdmin();
      expect(await usage(admin)).toEqual(figures(7, 0));

      vi.setSystemTime(midnight);

      expect(await usage(admin)).toEqual(figures(0, 0));
      expect(await day()).toMatchObject({ calls: 7 });
    });
  });

  it('answers 404 when it is off, and says so', async () => {
    const off = await createTestApp({ origins: {}, trustProxyHops: 1 });
    await off.listen(0);
    try {
      const student = await createStudent();
      await api('get', CV_IMPORTS, student.access, off).expect(200, {
        available: false,
        model: null,
      });
      const refused = await upload({ access: student.access, target: off });
      expect(refused.status).toBe(404);
      expect(refused.body).toMatchObject({ code: 'cv_imports_disabled' });
      expect(await findImport(student)).toBeNull();
    } finally {
      await off.close();
    }
    expect(workersAi.requests).toEqual([]);
  });
});
