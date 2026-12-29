import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { FeedbackMessage } from '../src/feedback/entities/feedback-message.entity.js';
import type { FeedbackRepository } from '../src/feedback/persistence/feedback.repository.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { User } from '../src/users/entities/user.entity.js';
import { createTestApp } from './support/create-test-app.js';
import { FakeGithub, profile } from './support/fake-github.js';
import { queryFailure } from './support/query-failure.js';
import { signIn } from './support/sign-in.js';
import { openTestDatabase } from './support/test-database.js';

const APP = 'http://app.localhost:5173';
const APP_HOST = 'app.localhost:5173';
const FEEDBACK = '/api/feedback';
const MESSAGE = 'I cannot find how to publish my page';

interface Student {
  id: number;
  email: string;
  access: string;
}

describe('feedback messages', () => {
  let app: NestExpressApplication;
  let database: DataSource;
  let github: FakeGithub;
  let students = 0;
  let visitors = 0;

  function nextIp(): string {
    visitors += 1;
    return `10.65.${Math.floor(visitors / 250)}.${visitors % 250}`;
  }

  function send(
    body: object,
    { access, origin = APP }: { access?: string; origin?: string | null } = {},
  ): request.Test {
    const test = request(app.getHttpServer())
      .post(FEEDBACK)
      .set('Host', APP_HOST)
      .set('X-Forwarded-For', nextIp());
    if (origin !== null) {
      void test.set('Origin', origin);
    }
    return (access ? test.set('Cookie', access) : test).send(body);
  }

  function filled(changes: object = {}) {
    return { message: MESSAGE, page: '/projects', ...changes };
  }

  async function createStudent(): Promise<Student> {
    students += 1;
    const email = `feedback-spec-${students}@example.org`;
    const access = await signIn(
      app,
      github,
      profile(6500 + students, `feedback-spec-${students}`, email),
      nextIp(),
    );
    const { id } = await database.manager.findOneByOrFail(User, { email });
    return { id, email, access };
  }

  function stored(): Promise<FeedbackMessage[]> {
    return database.manager.find(FeedbackMessage, { order: { id: 'ASC' } });
  }

  async function createPortfolio({ id, access }: Student): Promise<void> {
    await request(app.getHttpServer())
      .post('/api/portfolio')
      .set('Host', APP_HOST)
      .set('Origin', APP)
      .set('X-Forwarded-For', nextIp())
      .set('Cookie', access)
      .send({
        username: `feedback-${id}`,
        template: 'signature',
        acceptsTerms: true,
      })
      .expect(201);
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
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await database.manager.deleteAll(User);
    await app.close();
    await database.destroy();
  });

  it('stores the message and the page, linked to the account', async () => {
    const student = await createStudent();
    const response = await send(filled({ message: `  ${MESSAGE} \n` }), {
      access: student.access,
    });
    expect(response.status).toBe(204);
    expect(response.text).toBe('');
    expect(response.headers['cache-control']).toBe('no-store');
    expect(await stored()).toEqual([
      expect.objectContaining({
        userId: student.id,
        page: '/projects',
        message: MESSAGE,
        resolvedAt: null,
      }),
    ]);
  });

  it('stores the browser and the system it was sent with', async () => {
    const { access } = await createStudent();
    const client = { browser: 'Firefox 142', system: 'Windows' };
    await send(filled(client), { access }).expect(204);
    expect(await stored()).toEqual([expect.objectContaining(client)]);
  });

  it('keeps no browser and no system when none is sent', async () => {
    const { access } = await createStudent();
    await send(filled(), { access }).expect(204);
    expect(await stored()).toEqual([
      expect.objectContaining({ browser: null, system: null }),
    ]);
  });

  it('accepts an account without a portfolio and a suspended one', async () => {
    const without = await createStudent();
    const suspended = await createStudent();
    await createPortfolio(suspended);
    await database.manager.update(
      Portfolio,
      { userId: suspended.id },
      { status: 'suspended', suspensionReason: 'Phishing' },
    );
    for (const { access } of [without, suspended]) {
      await send(filled(), { access }).expect(204);
    }
    expect((await stored()).map(({ userId }) => userId)).toEqual([
      without.id,
      suspended.id,
    ]);
  });

  it.each([
    ['a message of 1,000 characters', { message: '😀'.repeat(1000) }],
    ['the home page', { page: '/' }],
    ['an unknown page of the dashboard', { page: '/nothing/here' }],
    ['a page that only starts like the API', { page: '/apis' }],
    ['a page of 200 characters', { page: `/${'a'.repeat(199)}` }],
    ['a browser without a version', { browser: 'Safari' }],
    ['a browser with a name of two words', { browser: 'Samsung Internet 28' }],
    ['a system alone', { system: 'iPadOS' }],
  ])('accepts %s', async (_case, changes) => {
    const { access } = await createStudent();
    await send(filled(changes), { access }).expect(204);
    expect(await stored()).toEqual([
      expect.objectContaining(filled(changes) as Partial<FeedbackMessage>),
    ]);
  });

  it.each<[string, object, string]>([
    ['no message', { message: undefined }, 'message'],
    ['an empty message', { message: '' }, 'message'],
    ['a blank message', { message: ' \n\t\u00a0 ' }, 'message'],
    [
      'a message of 1,001 characters',
      { message: '😀'.repeat(1001) },
      'message',
    ],
    ['a message that is not a text', { message: 3 }, 'message'],
    ['no page', { page: undefined }, 'page'],
    ['an empty page', { page: '' }, 'page'],
    ['a relative page', { page: 'projects' }, 'page'],
    ['a full address', { page: 'https://example.org/projects' }, 'page'],
    ['a page of another host', { page: '//example.org' }, 'page'],
    ['the API', { page: '/api' }, 'page'],
    ['a route of the API', { page: '/api/portfolio' }, 'page'],
    ['a page with parameters', { page: '/projects?token=secret' }, 'page'],
    ['a page with a fragment', { page: '/projects#secret' }, 'page'],
    ['a page with a backslash', { page: '/projects\\x' }, 'page'],
    ['a page with a space', { page: '/my projects' }, 'page'],
    ['a page with a control character', { page: '/projects\u0007' }, 'page'],
    ['a page of 201 characters', { page: `/${'a'.repeat(200)}` }, 'page'],
    ['an unknown browser', { browser: 'Netscape 4' }, 'browser'],
    ['a whole user agent', { browser: 'Mozilla/5.0 (X11)' }, 'browser'],
    ['a browser that is not a text', { browser: 3 }, 'browser'],
    ['an empty system', { system: '' }, 'system'],
    ['an unknown system', { system: 'BeOS' }, 'system'],
    ['a system followed by free text', { system: 'Linux <b>' }, 'system'],
    ['an unknown field', { userId: 1 }, 'userId'],
  ])('refuses %s', async (_case, changes, field) => {
    const { access } = await createStudent();
    const response = await send(filled(changes), { access });
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ field });
    expect(await stored()).toEqual([]);
  });

  it.each([undefined, 'accessToken=forged'])(
    'requires a session: %s',
    async (access) => {
      const response = await send(filled(), { access });
      expect(response.status).toBe(401);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(await stored()).toEqual([]);
    },
  );

  it.each([null, 'null', 'http://evil.example.org', 'http://localhost:3000'])(
    'refuses the origin %s',
    async (origin) => {
      const { access } = await createStudent();
      await send(filled(), { access, origin }).expect(403);
      expect(await stored()).toEqual([]);
    },
  );

  it('asks to sign in again when the account goes away while sending', async () => {
    const { id, access } = await createStudent();
    const repository = app.get<FeedbackRepository>('FeedbackRepository');
    const record = repository.record.bind(repository);
    vi.spyOn(repository, 'record').mockImplementation(async (feedback) => {
      await database.manager.delete(User, { id });
      await record(feedback);
    });
    const response = await send(filled(), { access });
    expect(response.status).toBe(401);
    expect(await stored()).toEqual([]);
  });

  it('says that a message was not saved, without logging it', async () => {
    const { access, email } = await createStudent();
    const logged: unknown[] = [];
    for (const level of ['log', 'warn', 'error'] as const) {
      vi.spyOn(Logger.prototype, level).mockImplementation((...line) => {
        logged.push(...line);
      });
    }
    vi.spyOn(
      app.get<FeedbackRepository>('FeedbackRepository'),
      'record',
    ).mockRejectedValue(
      Object.assign(queryFailure(), { parameters: [MESSAGE, email] }),
    );
    const response = await send(filled(), { access });
    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: 'Internal server error' });
    expect(logged).toEqual(['Unexpected error: QueryFailedError']);
    expect(await stored()).toEqual([]);
  });
});
