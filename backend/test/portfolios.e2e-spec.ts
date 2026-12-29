import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { InvalidSessionException } from '../src/common/exceptions/auth/invalid-session.exception.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import type { PortfolioRepository } from '../src/portfolios/persistence/portfolio.repository.js';
import { findUsernameProblem } from '../src/portfolios/username-rules.js';
import { PAGE_CACHE_CONTROL } from '../src/rendering/rendering.constants.js';
import { Template } from '../src/templates/entities/template.entity.js';
import { User } from '../src/users/entities/user.entity.js';
import { createTestApp } from './support/create-test-app.js';
import { FakeGithub, profile } from './support/fake-github.js';
import { signIn } from './support/sign-in.js';
import { openTestDatabase } from './support/test-database.js';

const APP = 'http://app.localhost:5173';
const PARALLEL = 10;
const ROUNDS = 5;

const TAKEN = { error: 'Username already taken', field: 'username' };
const ALREADY_EXISTS = { error: 'This account already has a portfolio' };
const UNAVAILABLE = { error: 'Template not available', field: 'template' };

interface Account {
  id: number;
  cookie: string;
}

interface Call {
  account?: Account;
  ip?: string;
}

describe('creating a portfolio', () => {
  let app: NestExpressApplication;
  let database: DataSource;
  let templates: Template[];
  let github: FakeGithub;
  let accounts = 0;
  let visitors = 0;

  function api(
    method: 'get' | 'post',
    path: string,
    { account, ip }: Call = {},
  ): request.Test {
    visitors += 1;
    const test = request(app.getHttpServer())
      [method](path)
      .set('Host', 'app.localhost:5173')
      .set('Origin', APP)
      .set(
        'X-Forwarded-For',
        ip ?? `10.0.${Math.floor(visitors / 250)}.${visitors % 250}`,
      );
    return account ? test.set('Cookie', account.cookie) : test;
  }

  function create(account: Account, body: object): request.Test {
    return api('post', '/api/portfolio', { account }).send(body);
  }

  function check(account: Account, username: string, ip?: string) {
    return api('get', '/api/portfolio/username-availability', {
      account,
      ip,
    }).query({ username });
  }

  async function acceptedAt({ id }: Account): Promise<Date | null> {
    const user = await database.manager.findOneByOrFail(User, { id });
    return user.termsAcceptedAt;
  }

  function visit(url: string): request.Test {
    return request(app.getHttpServer()).get(url).set('Host', 'localhost:3000');
  }

  async function createAccount(plan?: string): Promise<Account> {
    accounts += 1;
    const email = `portfolios-${accounts}@example.org`;
    const cookie = await signIn(
      app,
      github,
      profile(accounts, `student-${accounts}`, email),
      `10.1.${Math.floor(accounts / 250)}.${accounts % 250}`,
    );
    const { id } = await database.manager.findOneByOrFail(User, { email });
    if (plan) {
      await database.manager.update(User, id, { plan });
    }
    return { id, cookie };
  }

  function createAccounts(count: number): Promise<Account[]> {
    return Promise.all(Array.from({ length: count }, () => createAccount()));
  }

  function changeTemplate(
    slug: string,
    changes: Partial<Pick<Template, 'available' | 'minPlan'>>,
  ) {
    return database.manager.update(Template, { slug }, changes);
  }

  function expectOneCreation(
    responses: request.Response[],
    refusal: object,
  ): void {
    const statuses = responses.map(({ status }) => status).sort();
    expect(statuses).toEqual([201, ...Array<number>(PARALLEL - 1).fill(409)]);
    for (const response of responses.filter(({ status }) => status === 409)) {
      expect(response.body).toEqual(refusal);
    }
  }

  beforeAll(async () => {
    database = await openTestDatabase();
    templates = await database.manager.find(Template);
    app = await createTestApp({ origins: {}, trustProxyHops: 1 });
    await app.listen(0);
  });

  beforeEach(async () => {
    github = new FakeGithub();
    vi.stubGlobal('fetch', github.fetch);
    await database.manager.deleteAll(User);
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    for (const { id, available, minPlan } of templates) {
      await database.manager.update(Template, id, { available, minPlan });
    }
  });

  afterAll(async () => {
    await database.manager.deleteAll(User);
    await app.close();
    await database.destroy();
  });

  it.each([
    ['get', '/api/portfolio/username-availability?username=ada'],
    ['get', '/api/templates'],
    ['get', '/api/portfolio'],
    ['post', '/api/portfolio'],
  ] as const)('requires a session on %s %s', async (method, path) => {
    const forged = { id: 0, cookie: 'accessToken=forged' };
    for (const account of [undefined, forged]) {
      const response = await api(method, path, { account });
      expect(response.status).toBe(401);
      expect(response.headers['cache-control']).toBe('no-store');
    }
  });

  it('forbids caching what it says about an account', async () => {
    const account = await createAccount();
    const responses = [
      await create(account, {
        username: 'ada',
        template: 'minimal',
        acceptsTerms: true,
      }),
      await check(account, 'ada'),
      await api('get', '/api/templates', { account }),
      await api('get', '/api/portfolio', { account }),
    ];
    expect(responses.map(({ status }) => status)).toEqual([201, 200, 200, 200]);
    for (const response of responses) {
      expect(response.headers['cache-control']).toBe('no-store');
    }
  });

  describe('username availability', () => {
    it.each([
      ['ada-lovelace', 'available'],
      ['Ada', 'invalid'],
      ['ab', 'invalid'],
      ['', 'invalid'],
      ['a'.repeat(31), 'invalid'],
      ['a'.repeat(500), 'invalid'],
      ['admin', 'reserved'],
    ])('answers %j with %s', async (username, status) => {
      const response = await check(await createAccount(), username);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ status });
    });

    it('reports a username held by a draft as taken', async () => {
      const [owner, other] = await createAccounts(2);
      await create(owner, {
        username: 'ada',
        template: 'minimal',
        acceptsTerms: true,
      }).expect(201);
      for (const account of [owner, other]) {
        expect((await check(account, 'ada')).body).toEqual({ status: 'taken' });
      }
    });

    it.each([
      ['', 'username'],
      ['?username=abc&username=abd', 'username'],
      ['?username=abc&userId=1', 'userId'],
    ])('refuses the query %j', async (query, field) => {
      const response = await api(
        'get',
        `/api/portfolio/username-availability${query}`,
        { account: await createAccount() },
      );
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ field });
    });

    it.each([
      'abc',
      'a-1',
      '123',
      'a--b',
      'admin',
      'a'.repeat(30),
      'a'.repeat(31),
      '',
      'ab',
      'Abc',
      'ABC',
      '-abc',
      'abc-',
      'a_b',
      'a.b',
      'a/b',
      'a b',
      ' abc',
      'abc ',
      'abc\n',
      'abz\\z',
      'été',
    ])('applies the same pattern as the database to %j', async (username) => {
      const { id } = await database.manager.save(User, {
        email: 'pattern@example.org',
      });
      const accepted = await database
        .query(
          'INSERT INTO portfolios (user_id, username, display_name, headline, template_id) VALUES (?, ?, ?, ?, ?)',
          [id, username, 'Test', '{"fr":"Test"}', templates[0].id],
        )
        .then(
          () => true,
          () => false,
        );
      expect(findUsernameProblem(username) !== 'invalid').toBe(accepted);
    });
  });

  describe('template choice', () => {
    async function listFor(plan: string): Promise<unknown> {
      const account = await createAccount(plan);
      const response = await api('get', '/api/templates', { account });
      expect(response.status).toBe(200);
      return response.body;
    }

    const listed = (slug: string, name: string) => ({
      slug,
      name,
      defaults: expect.any(Object) as object,
    });
    const signature = listed('signature', 'Signature');
    const minimal = listed('minimal', 'Minimal');
    const others = [
      listed('neon', 'Néon'),
      listed('commit', 'Commit'),
      listed('nuage', 'Nuage'),
      listed('bureau', 'Bureau'),
      listed('arum', 'Arum'),
    ];

    it('lists only what the plan can use, in creation order', async () => {
      expect(await listFor('free')).toEqual([signature, minimal, ...others]);
      await changeTemplate('signature', { minPlan: 'pro' });
      expect(await listFor('free')).toEqual([minimal, ...others]);
      expect(await listFor('pro')).toEqual([signature, minimal, ...others]);
      await changeTemplate('signature', { available: false });
      expect(await listFor('pro')).toEqual([minimal, ...others]);
    });

    it('refuses an unknown, withdrawn or paid template alike', async () => {
      await changeTemplate('signature', { available: false });
      await changeTemplate('minimal', { minPlan: 'pro' });
      const account = await createAccount();
      for (const template of ['nope', '', 'signature', 'minimal']) {
        const response = await create(account, {
          username: 'ada',
          template,
          acceptsTerms: true,
        });
        expect(response.status).toBe(400);
        expect(response.body).toEqual(UNAVAILABLE);
      }
      expect(await database.manager.count(Portfolio)).toBe(0);
    });

    it('accepts a paid template from a paid account', async () => {
      await changeTemplate('minimal', { minPlan: 'pro' });
      await create(await createAccount('pro'), {
        username: 'ada',
        template: 'minimal',
        acceptsTerms: true,
      }).expect(201);
    });
  });

  describe('creation', () => {
    const draft = {
      username: 'ada',
      status: 'draft',
      suspensionReason: null,
      displayName: 'ada',
      headline: { fr: 'Bienvenue sur mon portfolio' },
      defaultLocale: 'fr',
      url: 'http://localhost:3000/ada',
      template: {
        slug: 'minimal',
        name: 'Minimal',
        defaults: expect.any(Object) as object,
      },
      config: { version: 1 },
      firstPublishedAt: null,
    };

    it('creates a draft and describes it', async () => {
      const account = await createAccount();
      expect(await acceptedAt(account)).toBeNull();
      const before = Date.now();
      const created = await create(account, {
        username: 'ada',
        template: 'minimal',
        acceptsTerms: true,
      });
      expect(created.status).toBe(201);
      expect(created.body).toEqual(draft);
      const read = await api('get', '/api/portfolio', { account });
      expect(read.status).toBe(200);
      expect(read.body).toEqual(draft);
      await expect(
        database.manager.findOneByOrFail(Portfolio, { userId: account.id }),
      ).resolves.toMatchObject({ config: { version: 1 }, bio: null });
      const recorded = (await acceptedAt(account))!.getTime();
      expect(recorded).toBeGreaterThan(before - 1000);
      expect(recorded).toBeLessThan(Date.now() + 1000);
    });

    it('only describes the portfolio of the signed-in account', async () => {
      const [first, second, third] = await createAccounts(3);
      await create(first, {
        username: 'first',
        template: 'minimal',
        acceptsTerms: true,
      });
      await create(second, {
        username: 'second',
        template: 'signature',
        acceptsTerms: true,
      });
      for (const [account, username] of [
        [first, 'first'],
        [second, 'second'],
      ] as const) {
        const response = await api(
          'get',
          `/api/portfolio?userId=${first.id}&username=first`,
          { account },
        );
        expect(response.body).toMatchObject({ username });
      }
      const none = await api('get', '/api/portfolio', { account: third });
      expect(none.status).toBe(404);
      expect(none.body).toEqual({ error: 'Portfolio not found' });
    });

    it('refuses a second portfolio', async () => {
      const account = await createAccount();
      await create(account, {
        username: 'ada',
        template: 'minimal',
        acceptsTerms: true,
      });
      for (const username of ['ada', 'grace']) {
        const response = await create(account, {
          username,
          template: 'minimal',
          acceptsTerms: true,
        });
        expect(response.status).toBe(409);
        expect(response.body).toEqual(ALREADY_EXISTS);
      }
    });

    it.each([
      ['Ada', 'Invalid username'],
      ['', 'Invalid username'],
      ['admin', 'Reserved username'],
    ])('refuses the username %j', async (username, error) => {
      const response = await create(await createAccount(), {
        username,
        template: 'minimal',
        acceptsTerms: true,
      });
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error, field: 'username' });
      expect(await database.manager.count(Portfolio)).toBe(0);
    });

    it('refuses a username that is taken', async () => {
      const [owner, other] = await createAccounts(2);
      await create(owner, {
        username: 'ada',
        template: 'minimal',
        acceptsTerms: true,
      });
      const response = await create(other, {
        username: 'ada',
        template: 'minimal',
        acceptsTerms: true,
      });
      expect(response.status).toBe(409);
      expect(response.body).toEqual(TAKEN);
      expect(await acceptedAt(other)).toBeNull();
    });

    const valid = {
      username: 'ada',
      template: 'minimal',
      acceptsTerms: true,
    };

    it.each([
      [{ ...valid, userId: 1 }, 'userId'],
      [{ ...valid, status: 'published' }, 'status'],
      [{ ...valid, username: 'a'.repeat(31) }, 'username'],
      [{ ...valid, template: 'a'.repeat(41) }, 'template'],
      [{ ...valid, username: 123 }, 'username'],
      [{ ...valid, template: ['minimal'] }, 'template'],
      [{ username: 'ada' }, 'template'],
      [{ template: 'minimal' }, 'username'],
      [undefined, 'username'],
      [{ username: 'ada', template: 'minimal' }, 'acceptsTerms'],
      [{ ...valid, acceptsTerms: false }, 'acceptsTerms'],
      [{ ...valid, acceptsTerms: null }, 'acceptsTerms'],
      [{ ...valid, acceptsTerms: 'true' }, 'acceptsTerms'],
      [{ ...valid, acceptsTerms: 1 }, 'acceptsTerms'],
      [{ ...valid, termsAcceptedAt: '2020-01-01' }, 'termsAcceptedAt'],
    ])('refuses the body %j', async (body, field) => {
      const account = await createAccount();
      const response = await api('post', '/api/portfolio', { account }).send(
        body,
      );
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ field });
      expect(await database.manager.count(Portfolio)).toBe(0);
      expect(await acceptedAt(account)).toBeNull();
    });

    it('refuses a body that is not an object', async () => {
      const response = await create(await createAccount(), [valid]);
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'Invalid request' });
    });

    it('creates nothing for an account deleted meanwhile', async () => {
      const repository = app.get<PortfolioRepository>('PortfoliosRepository');
      await expect(
        repository.create(
          {
            userId: 4_000_000_000,
            username: 'ada',
            displayName: 'ada',
            templateId: templates[0].id,
            status: 'draft',
            defaultLocale: 'fr',
            headline: { fr: 'Test' },
            config: { version: 1 },
          },
          new Date(),
        ),
      ).rejects.toThrow(InvalidSessionException);
    });

    it('stays hidden until it is published', async () => {
      await create(await createAccount(), valid).expect(201);
      const headers = (response: request.Response) => ({
        ...response.headers,
        date: undefined,
      });
      for (const [hidden, unknown] of [
        ['/ada', '/bob'],
        ['/assets/portfolios/ada/avatar', '/assets/portfolios/bob/avatar'],
      ]) {
        const draftPage = await visit(hidden);
        const unknownPage = await visit(unknown);
        expect(draftPage.status).toBe(404);
        expect(draftPage.text).toBe(unknownPage.text);
        expect(headers(draftPage)).toEqual(headers(unknownPage));
      }
      await database.manager.update(
        Portfolio,
        { username: 'ada' },
        { status: 'published' },
      );
      const published = await visit('/ada');
      expect(published.status).toBe(200);
      expect(published.headers['cache-control']).toBe(PAGE_CACHE_CONTROL);
      expect(published.text).toContain('Bienvenue sur mon portfolio');
    });
  });

  describe('simultaneous requests', () => {
    it('gives a username to only one account', async () => {
      for (let round = 0; round < ROUNDS; round += 1) {
        const username = `contested-${round}`;
        const competitors = await createAccounts(PARALLEL);
        const responses = await Promise.all(
          competitors.map((account) =>
            create(account, {
              username,
              template: 'minimal',
              acceptsTerms: true,
            }),
          ),
        );
        expectOneCreation(responses, TAKEN);
        expect(await database.manager.countBy(Portfolio, { username })).toBe(1);
      }
    });

    it.each([
      ['different usernames', (index: number) => `name-${index}`],
      ['the same username', () => 'same-name'],
    ])('gives an account one portfolio with %s', async (_label, nameOf) => {
      for (let round = 0; round < ROUNDS; round += 1) {
        await database.manager.deleteAll(User);
        const account = await createAccount();
        const responses = await Promise.all(
          Array.from({ length: PARALLEL }, (_, index) =>
            create(account, {
              username: nameOf(index),
              template: 'minimal',
              acceptsTerms: true,
            }),
          ),
        );
        expectOneCreation(responses, ALREADY_EXISTS);
        expect(
          await database.manager.countBy(Portfolio, { userId: account.id }),
        ).toBe(1);
      }
    });
  });
});
