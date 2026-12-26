import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import type { PathStepResponseDto } from '../src/portfolios/dto/path-step-response.dto.js';
import { PathStep } from '../src/portfolios/entities/path-step.entity.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import {
  PATH_STEPS_MAX_COUNT,
  STEP_DESCRIPTION_MAX_LENGTH,
  STEP_PLACE_MAX_LENGTH,
  STEP_TITLE_MAX_LENGTH,
  TECHNOLOGIES_MAX_COUNT,
  TECHNOLOGY_MAX_LENGTH,
} from '../src/portfolios/path.constants.js';
import { User } from '../src/users/entities/user.entity.js';
import { createTestApp } from './support/create-test-app.js';
import { FakeGithub, profile } from './support/fake-github.js';
import { signIn } from './support/sign-in.js';
import { openTestDatabase } from './support/test-database.js';

const APP = 'http://app.localhost:5173';
const STEPS = '/api/portfolio/path-steps';
const ORDER = `${STEPS}/order`;
const PARALLEL = 10;
const ROUNDS = 5;
const SCRIPT = '<script>alert(1)</script>';
const ESCAPED_SCRIPT = '&lt;script&gt;alert(1)&lt;/script&gt;';

const STEP = {
  kind: 'education',
  title: { fr: 'Licence' },
  place: 'Lyon',
};
const NOT_FOUND = { error: 'Path step not found' };
const NO_PORTFOLIO = { error: 'Portfolio not found' };
const BAD_ORDER = { error: 'Invalid field', field: 'pathSteps' };
const BAD_DATES = {
  error: 'End date is before the start date',
  field: 'endedOn',
};
const NO_TITLE = {
  error: 'Title is required in the default language',
  field: 'title',
};
const LIMIT = {
  error: `Too many path steps: ${PATH_STEPS_MAX_COUNT} at most`,
};

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

interface Account {
  id: number;
  username: string;
  portfolioId: number;
  cookie: string;
}

describe('the path steps of an account', () => {
  let app: NestExpressApplication;
  let database: DataSource;
  let github: FakeGithub;
  let accounts = 0;
  let visitors = 0;

  function api(method: Method, path: string, account?: Account): request.Test {
    visitors += 1;
    const test = request(app.getHttpServer())
      [method](path)
      .set('Host', 'app.localhost:5173')
      .set('Origin', APP)
      .set(
        'X-Forwarded-For',
        `10.0.${Math.floor(visitors / 250)}.${visitors % 250}`,
      );
    return account ? test.set('Cookie', account.cookie) : test;
  }

  async function signUp(): Promise<Account> {
    accounts += 1;
    const email = `steps-${accounts}@example.org`;
    const username = `student-${accounts}`;
    const cookie = await signIn(
      app,
      github,
      profile(accounts, username, email),
      `10.1.${Math.floor(accounts / 250)}.${accounts % 250}`,
    );
    const { id } = await database.manager.findOneByOrFail(User, { email });
    return { id, username, cookie, portfolioId: 0 };
  }

  async function createAccount(template = 'minimal'): Promise<Account> {
    const account = await signUp();
    await api('post', '/api/portfolio', account)
      .send({ username: account.username, template, acceptsTerms: true })
      .expect(201);
    const { id } = await database.manager.findOneByOrFail(Portfolio, {
      userId: account.id,
    });
    return { ...account, portfolioId: id };
  }

  function create(account: Account, body: object = {}): request.Test {
    return api('post', STEPS, account).send({ ...STEP, ...body });
  }

  async function add(
    account: Account,
    body: object = {},
  ): Promise<PathStepResponseDto> {
    const response = await create(account, body);
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return response.body as PathStepResponseDto;
  }

  async function addTitled(
    account: Account,
    ...titles: string[]
  ): Promise<PathStepResponseDto[]> {
    const added: PathStepResponseDto[] = [];
    for (const fr of titles) {
      added.push(await add(account, { title: { fr } }));
    }
    return added;
  }

  async function list(account: Account): Promise<PathStepResponseDto[]> {
    const response = await api('get', STEPS, account);
    expect(response.status).toBe(200);
    return response.body as PathStepResponseDto[];
  }

  function patch(account: Account, id: number, body: object): request.Test {
    return api('patch', `${STEPS}/${id}`, account).send(body);
  }

  function order(account: Account, pathSteps: unknown): request.Test {
    return api('put', ORDER, account).send({ pathSteps });
  }

  function stored({ portfolioId }: Account): Promise<PathStep[]> {
    return database.manager.find(PathStep, {
      where: { portfolioId },
      order: { position: 'ASC', id: 'ASC' },
    });
  }

  async function aboutPage(
    account: Account,
    query: Record<string, string> = {},
  ): Promise<string> {
    const response = await request(app.getHttpServer())
      .get(`/${account.username}/about`)
      .query(query)
      .set('Host', 'localhost:3000');
    expect(response.status).toBe(200);
    return response.text;
  }

  function publish({ portfolioId }: Account) {
    return database.manager.update(Portfolio, portfolioId, {
      status: 'published',
      headline: { fr: 'Bonjour', en: 'Hello' },
    });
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

  const routes = [
    ['get', STEPS, undefined],
    ['get', `${STEPS}/1`, undefined],
    ['post', STEPS, STEP],
    ['patch', `${STEPS}/1`, { place: 'Paris' }],
    ['put', ORDER, { pathSteps: [] }],
    ['delete', `${STEPS}/1`, undefined],
  ] as const;

  it.each(routes)('requires a session on %s %s', async (method, path, body) => {
    const forged = { cookie: 'accessToken=forged' } as Account;
    for (const account of [undefined, forged]) {
      const response = await api(method, path, account).send(body);
      expect(response.status).toBe(401);
      expect(response.headers['cache-control']).toBe('no-store');
    }
  });

  it.each(routes)(
    'answers 404 without a portfolio on %s %s',
    async (method, path, body) => {
      const response = await api(method, path, await signUp()).send(body);
      expect(response.status).toBe(404);
      expect(response.body).toEqual(NO_PORTFOLIO);
      expect(response.headers['cache-control']).toBe('no-store');
    },
  );

  it('creates, reads, changes, orders and deletes a step', async () => {
    const account = await createAccount();
    const created = await create(account, {
      kind: 'experience',
      title: { fr: '  Stage  ', en: 'Internship' },
      place: '  Studio  ',
      startedOn: '2025-04-01',
      endedOn: '2025-06-30',
      description: { fr: 'Un.\n\nDeux.', en: null },
      stack: [' TypeScript ', 'SQL'],
    });
    expect(created.status).toBe(201);
    const step = created.body as PathStepResponseDto;
    expect(step).toEqual({
      id: expect.any(Number) as number,
      kind: 'experience',
      title: { fr: 'Stage', en: 'Internship' },
      place: 'Studio',
      startedOn: '2025-04-01',
      endedOn: '2025-06-30',
      description: { fr: 'Un.\n\nDeux.', en: null },
      stack: ['TypeScript', 'SQL'],
    });
    const path = `${STEPS}/${step.id}`;

    const read = await api('get', path, account);
    expect(read.status).toBe(200);
    expect(read.body).toEqual(step);

    const updated = await patch(account, step.id, {
      title: { en: null },
      description: { en: 'One.' },
      endedOn: null,
    });
    expect(updated.status).toBe(200);
    expect(updated.body).toEqual({
      ...step,
      title: { fr: 'Stage', en: null },
      description: { fr: 'Un.\n\nDeux.', en: 'One.' },
      endedOn: null,
    });

    const second = await add(account);
    expect(second).toMatchObject({
      startedOn: null,
      endedOn: null,
      description: { fr: null, en: null },
      stack: [],
    });
    expect(await list(account)).toEqual([updated.body, second]);

    const reordered = await order(account, [second.id, step.id]);
    expect(reordered.status).toBe(200);
    expect(reordered.body).toEqual([second, updated.body]);
    expect(await list(account)).toEqual(reordered.body);

    const cleared = await patch(account, step.id, { description: null });
    expect(cleared.body).toMatchObject({
      description: { fr: null, en: null },
    });
    await expect(
      database.manager.findOneByOrFail(PathStep, { id: step.id }),
    ).resolves.toMatchObject({ description: null });

    const deleted = await api('delete', path, account);
    expect(deleted.status).toBe(204);
    expect((await api('get', path, account)).status).toBe(404);
    expect(await list(account)).toEqual([second]);
    for (const response of [created, read, updated, reordered, deleted]) {
      expect(response.headers['cache-control']).toBe('no-store');
    }
  });

  it('places a new step after the last one', async () => {
    const account = await createAccount();
    const [first] = await addTitled(account, 'a', 'b', 'c');
    await api('delete', `${STEPS}/${first.id}`, account).expect(204);
    await addTitled(account, 'd');
    expect((await list(account)).map(({ title }) => title.fr)).toEqual([
      'b',
      'c',
      'd',
    ]);
  });

  it('accepts every field at its limit', async () => {
    const full = (length: number) => '🎓'.repeat(length);
    const body = {
      kind: 'next',
      title: {
        fr: full(STEP_TITLE_MAX_LENGTH),
        en: full(STEP_TITLE_MAX_LENGTH),
      },
      place: full(STEP_PLACE_MAX_LENGTH),
      startedOn: '1900-01-01',
      endedOn: '2099-12-31',
      description: {
        fr: full(STEP_DESCRIPTION_MAX_LENGTH),
        en: full(STEP_DESCRIPTION_MAX_LENGTH),
      },
      stack: Array<string>(TECHNOLOGIES_MAX_COUNT).fill(
        full(TECHNOLOGY_MAX_LENGTH),
      ),
    };
    await expect(add(await createAccount(), body)).resolves.toMatchObject(body);
  });

  const long = (length: number) => 'a'.repeat(length + 1);
  const refusedFields: [object, string][] = [
    [{ kind: 'holiday' }, 'kind'],
    [{ kind: SCRIPT }, 'kind'],
    [{ kind: null }, 'kind'],
    [{ title: 'Licence' }, 'title'],
    [{ title: null }, 'title'],
    [{ title: {} }, 'title'],
    [{ title: { de: 'x' } }, 'de'],
    [{ title: { fr: 1 } }, 'title'],
    [{ title: { fr: long(STEP_TITLE_MAX_LENGTH) } }, 'title'],
    [{ title: { en: long(STEP_TITLE_MAX_LENGTH) } }, 'title'],
    [{ title: { fr: 'a\nb' } }, 'title'],
    [{ title: { fr: 'a\u0000' } }, 'title'],
    [{ title: { fr: '   ' } }, 'title'],
    [{ title: { fr: null } }, 'title'],
    [{ place: '' }, 'place'],
    [{ place: '   ' }, 'place'],
    [{ place: null }, 'place'],
    [{ place: 'a\tb' }, 'place'],
    [{ place: '\ud800' }, 'place'],
    [{ place: long(STEP_PLACE_MAX_LENGTH) }, 'place'],
    [{ startedOn: '2025-02-29' }, 'startedOn'],
    [{ startedOn: '1899-12-31' }, 'startedOn'],
    [{ startedOn: '' }, 'startedOn'],
    [{ startedOn: SCRIPT }, 'startedOn'],
    [{ startedOn: 2025 }, 'startedOn'],
    [{ endedOn: '2100-01-01' }, 'endedOn'],
    [{ endedOn: '2025-13-01' }, 'endedOn'],
    [{ endedOn: '2025-01-01T00:00:00Z' }, 'endedOn'],
    [{ endedOn: SCRIPT }, 'endedOn'],
    [{ description: 'text' }, 'description'],
    [{ description: {} }, 'description'],
    [{ description: { de: 'x' } }, 'de'],
    [{ description: { fr: 1 } }, 'description'],
    [{ description: { fr: long(STEP_DESCRIPTION_MAX_LENGTH) } }, 'description'],
    [{ description: { en: long(STEP_DESCRIPTION_MAX_LENGTH) } }, 'description'],
    [{ stack: 'React' }, 'stack'],
    [{ stack: null }, 'stack'],
    [{ stack: [''] }, 'stack'],
    [{ stack: ['  '] }, 'stack'],
    [{ stack: ['a\nb'] }, 'stack'],
    [{ stack: [1] }, 'stack'],
    [{ stack: [long(TECHNOLOGY_MAX_LENGTH)] }, 'stack'],
    [{ id: 1 }, 'id'],
    [{ position: 0 }, 'position'],
    [{ portfolioId: 1 }, 'portfolioId'],
  ];

  it('refuses an invalid field on creation and on change', async () => {
    const account = await createAccount();
    const step = await add(account);
    for (const [body, field] of refusedFields) {
      for (const response of [
        await create(account, body),
        await patch(account, step.id, body),
      ]) {
        expect(response.status, JSON.stringify(body)).toBe(400);
        expect(response.body, JSON.stringify(body)).toMatchObject({ field });
      }
    }
    expect(await list(account)).toEqual([step]);
  });

  it.each(['kind', 'title', 'place'])(
    'refuses to create without %s',
    async (field) => {
      const account = await createAccount();
      const response = await create(account, { [field]: undefined });
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'Missing field', field });
      expect(await stored(account)).toEqual([]);
    },
  );

  it('refuses to change nothing', async () => {
    const account = await createAccount();
    const { id } = await add(account);
    for (const body of [{}, [], undefined]) {
      const response = await patch(account, id, body as object);
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'Invalid request' });
    }
  });

  it('wants a title in the default language, only when a title is sent', async () => {
    const account = await createAccount();
    const english = await create(account, { title: { en: 'Degree' } });
    expect(english.status).toBe(400);
    expect(english.body).toEqual(NO_TITLE);

    const step = await add(account);
    await api('patch', '/api/portfolio/profile', account)
      .send({ defaultLocale: 'en', headline: { en: 'Student' } })
      .expect(200);

    const moved = await patch(account, step.id, { place: 'Paris' });
    expect(moved.status).toBe(200);
    expect(moved.body).toMatchObject({ title: { fr: 'Licence', en: null } });
    const renamed = await patch(account, step.id, { title: { fr: 'BUT' } });
    expect(renamed.status).toBe(400);
    expect(renamed.body).toEqual(NO_TITLE);
    await patch(account, step.id, { title: { en: 'Degree', fr: null } }).expect(
      200,
    );
    await add(account, { title: { en: 'Internship' } });
  });

  describe('dates', () => {
    const DATES = { startedOn: '2024-09-01', endedOn: '2025-06-30' };

    it('refuses an end before the start on creation', async () => {
      const account = await createAccount();
      const response = await create(account, {
        startedOn: '2025-01-02',
        endedOn: '2025-01-01',
      });
      expect(response.status).toBe(400);
      expect(response.body).toEqual(BAD_DATES);
      expect(await stored(account)).toEqual([]);
    });

    it.each([
      { startedOn: '2025-07-01' },
      { endedOn: '2024-08-31' },
      { startedOn: '2025-01-02', endedOn: '2025-01-01' },
    ])('refuses to change to %j', async (body) => {
      const account = await createAccount();
      const step = await add(account, DATES);
      const response = await patch(account, step.id, body);
      expect(response.status).toBe(400);
      expect(response.body).toEqual(BAD_DATES);
      expect(await list(account)).toEqual([step]);
    });

    it('accepts equal dates, an open start and an open end', async () => {
      const account = await createAccount();
      const day = { startedOn: '2025-01-01', endedOn: '2025-01-01' };
      const { id } = await add(account, day);
      await add(account, { startedOn: '2025-01-01' });
      await add(account, { endedOn: '2025-01-01' });
      await patch(account, id, { startedOn: null }).expect(200);
      await patch(account, id, { endedOn: null }).expect(200);
      await patch(account, id, { startedOn: '2030-01-01' }).expect(200);
    });

    it('stays in order under simultaneous changes', async () => {
      const account = await createAccount();
      const { id } = await add(account, DATES);
      for (let round = 0; round < ROUNDS; round += 1) {
        await patch(account, id, DATES).expect(200);
        const responses = await Promise.all([
          patch(account, id, { startedOn: '2025-05-01' }),
          patch(account, id, { endedOn: '2025-03-01' }),
        ]);
        expect(responses.map(({ status }) => status).sort()).toEqual([
          200, 400,
        ]);
        const [{ startedOn, endedOn }] = await stored(account);
        expect(endedOn! >= startedOn!).toBe(true);
      }
    });
  });

  describe('limits', () => {
    function fill({ portfolioId }: Account, count: number) {
      return database.manager.insert(
        PathStep,
        Array.from({ length: count }, (_, position) => ({
          portfolioId,
          kind: 'education' as const,
          title: { fr: `Step ${position}` },
          place: 'Lyon',
          stack: [],
          position,
        })),
      );
    }

    it('names the number of steps it stops at', async () => {
      const account = await createAccount();
      await fill(account, PATH_STEPS_MAX_COUNT - 1);
      const { id } = await add(account);
      const refused = await create(account);
      expect(refused.status).toBe(400);
      expect(refused.body).toEqual(LIMIT);
      expect(await stored(account)).toHaveLength(PATH_STEPS_MAX_COUNT);
      await api('delete', `${STEPS}/${id}`, account).expect(204);
      await add(account);
    });

    it('lets only one of simultaneous creations take the last place', async () => {
      for (let round = 0; round < ROUNDS; round += 1) {
        const account = await createAccount();
        await fill(account, PATH_STEPS_MAX_COUNT - 1);
        const responses = await Promise.all(
          Array.from({ length: PARALLEL }, () => create(account)),
        );
        expect(responses.map(({ status }) => status).sort()).toEqual([
          201,
          ...Array<number>(PARALLEL - 1).fill(400),
        ]);
        for (const { status, body } of responses) {
          if (status === 400) {
            expect(body).toEqual(LIMIT);
          }
        }
        expect(await stored(account)).toHaveLength(PATH_STEPS_MAX_COUNT);
      }
    });

    it('names the number of technologies it stops at', async () => {
      const account = await createAccount();
      const step = await add(account);
      const stack = Array<string>(TECHNOLOGIES_MAX_COUNT + 1).fill('C');
      for (const response of [
        await create(account, { stack }),
        await patch(account, step.id, { stack }),
      ]) {
        expect(response.status).toBe(400);
        expect(response.body).toEqual({
          error: `Too many technologies: ${TECHNOLOGIES_MAX_COUNT} at most`,
          field: 'stack',
        });
      }
      expect(await list(account)).toEqual([step]);
    });
  });

  it("treats another account's step like one that does not exist", async () => {
    const [owner, intruder] = [await createAccount(), await createAccount()];
    const step = await add(owner, {
      startedOn: '2024-09-01',
      endedOn: '2025-06-30',
    });
    const before = await stored(owner);
    const attempts = [`${step.id}`, '4294967295', '9999999999', 'abc', '0'];
    attempts.push(`0${step.id}`, `${step.id}.0`, `${step.id}%20`);
    const changes = [
      { place: 'Stolen' },
      { title: { en: 'Stolen' } },
      { title: { fr: null } },
      { startedOn: '2030-01-01' },
    ];
    for (const id of attempts) {
      const path = `${STEPS}/${id}`;
      const responses = [
        await api('get', path, intruder),
        await api('delete', path, intruder),
      ];
      for (const body of changes) {
        responses.push(await api('patch', path, intruder).send(body));
      }
      for (const response of responses) {
        expect(response.status, id).toBe(404);
        expect(response.body, id).toEqual(NOT_FOUND);
      }
    }
    expect(await list(intruder)).toEqual([]);
    expect(await stored(owner)).toEqual(before);
  });

  describe('order', () => {
    it('refuses anything but exactly the own steps', async () => {
      const [owner, other] = [await createAccount(), await createAccount()];
      const [a, b, c] = (await addTitled(owner, 'a', 'b', 'c')).map(
        ({ id }) => id,
      );
      const foreign = (await add(other)).id;
      const before = await stored(owner);
      for (const pathSteps of [
        [c, b, foreign],
        [c, b, a, foreign],
        [c, b, 4294967295],
        [c, b],
        [c, b, b],
        [c, b, a, a],
        [],
        [c, b, `${a}`],
        [c, b, 1.5],
        'abc',
        undefined,
      ]) {
        const response = await order(owner, pathSteps);
        expect(response.status, JSON.stringify(pathSteps)).toBe(400);
        expect(response.body).toEqual(
          pathSteps === undefined
            ? { error: 'Missing field', field: 'pathSteps' }
            : BAD_ORDER,
        );
      }
      expect(await stored(owner)).toEqual(before);
      await expect(stored(other)).resolves.toMatchObject([
        { id: foreign, position: 0 },
      ]);
    });

    it('is shown on the published page', async () => {
      const account = await createAccount();
      const ids = (await addTitled(account, 'Alpha', 'Bravo', 'Charlie')).map(
        ({ id }) => id,
      );
      await publish(account);
      const titles = async () =>
        (await aboutPage(account)).match(/Alpha|Bravo|Charlie/g);
      expect(await titles()).toEqual(['Alpha', 'Bravo', 'Charlie']);
      await order(account, [ids[2], ids[0], ids[1]]).expect(200);
      expect(await titles()).toEqual(['Charlie', 'Alpha', 'Bravo']);
    });

    it('is not half applied when a write fails in the middle', async () => {
      const account = await createAccount();
      const ids: number[] = [];
      for (const place of ['a', 'b', 'c']) {
        ids.push((await add(account, { place })).id);
      }
      const [a, b, c] = ids;
      const before = await stored(account);
      const log = vi
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);
      await database.query(
        `ALTER TABLE path_steps ADD CONSTRAINT ck_test_order CHECK (place <> 'a' OR position <> 1)`,
      );
      try {
        const response = await order(account, [c, a, b]);
        expect(response.status).toBe(500);
        expect(response.body).toEqual({ error: 'Internal server error' });
        expect(log).toHaveBeenCalledWith('Unexpected error: QueryFailedError');
      } finally {
        await database.query(
          'ALTER TABLE path_steps DROP CONSTRAINT ck_test_order',
        );
      }
      expect(await stored(account)).toEqual(before);
    });
  });

  describe.each(['signature', 'minimal'])(
    'script tags on the %s template',
    (template) => {
      const hostile = (field: string) => `${SCRIPT} ${field}`;

      it('are displayed as text', async () => {
        const account = await createAccount(template);
        await add(account, {
          title: { fr: hostile('title.fr'), en: hostile('title.en') },
          place: hostile('place'),
          description: { fr: hostile('text.fr'), en: hostile('text.en') },
          stack: [hostile('stack')],
        });
        await publish(account);

        for (const lang of ['fr', 'en']) {
          const page = await aboutPage(account, { lang });
          expect(page).not.toContain(SCRIPT);
          for (const field of [
            `title.${lang}`,
            'place',
            `text.${lang}`,
            'stack',
          ]) {
            expect(page, field).toContain(`${ESCAPED_SCRIPT} ${field}`);
          }
        }
      });
    },
  );
});
