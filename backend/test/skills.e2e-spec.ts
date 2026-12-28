import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import type { SkillResponseDto } from '../src/portfolios/dto/skill-response.dto.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { Skill } from '../src/portfolios/entities/skill.entity.js';
import {
  SKILL_CATEGORY_MAX_LENGTH,
  SKILL_NAME_MAX_LENGTH,
  SKILLS_MAX_COUNT,
} from '../src/portfolios/path.constants.js';
import { User } from '../src/users/entities/user.entity.js';
import { createTestApp } from './support/create-test-app.js';
import { FakeGithub, profile } from './support/fake-github.js';
import { signIn } from './support/sign-in.js';
import { openTestDatabase } from './support/test-database.js';

const APP = 'http://app.localhost:5173';
const SKILLS = '/api/portfolio/skills';
const ORDER = `${SKILLS}/order`;
const PARALLEL = 10;
const ROUNDS = 5;
const SCRIPT = '<script>alert(1)</script>';
const ESCAPED_SCRIPT = '&lt;script&gt;alert(1)&lt;/script&gt;';

const SKILL = { category: 'Langages', name: 'TypeScript' };
const NOT_FOUND = { error: 'Skill not found' };
const NO_PORTFOLIO = { error: 'Portfolio not found' };
const BAD_ORDER = { error: 'Invalid field', field: 'skills' };
const TAKEN = { error: 'Skill already in this category', field: 'name' };
const LIMIT = { error: `Too many skills: ${SKILLS_MAX_COUNT} at most` };

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

interface Account {
  id: number;
  username: string;
  portfolioId: number;
  cookie: string;
}

describe('the skills of an account', () => {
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
    const email = `skills-${accounts}@example.org`;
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
    return api('post', SKILLS, account).send({ ...SKILL, ...body });
  }

  async function add(
    account: Account,
    body: object = {},
  ): Promise<SkillResponseDto> {
    const response = await create(account, body);
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return response.body as SkillResponseDto;
  }

  async function addNamed(
    account: Account,
    ...names: string[]
  ): Promise<SkillResponseDto[]> {
    const added: SkillResponseDto[] = [];
    for (const name of names) {
      added.push(await add(account, { name }));
    }
    return added;
  }

  async function list(account: Account): Promise<SkillResponseDto[]> {
    const response = await api('get', SKILLS, account);
    expect(response.status).toBe(200);
    return response.body as SkillResponseDto[];
  }

  function patch(account: Account, id: number, body: object): request.Test {
    return api('patch', `${SKILLS}/${id}`, account).send(body);
  }

  function order(account: Account, skills: unknown): request.Test {
    return api('put', ORDER, account).send({ skills });
  }

  function stored({ portfolioId }: Account): Promise<Skill[]> {
    return database.manager.find(Skill, {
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
    ['get', SKILLS, undefined],
    ['get', `${SKILLS}/1`, undefined],
    ['post', SKILLS, SKILL],
    ['patch', `${SKILLS}/1`, { name: 'Go' }],
    ['put', ORDER, { skills: [] }],
    ['delete', `${SKILLS}/1`, undefined],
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

  it('creates, reads, changes, orders and deletes a skill', async () => {
    const account = await createAccount();
    const created = await create(account, {
      category: '  Langages  ',
      name: '  C  ',
    });
    expect(created.status).toBe(201);
    const skill = created.body as SkillResponseDto;
    expect(skill).toEqual({
      id: expect.any(Number) as number,
      category: 'Langages',
      name: 'C',
    });
    const path = `${SKILLS}/${skill.id}`;

    const read = await api('get', path, account);
    expect(read.status).toBe(200);
    expect(read.body).toEqual(skill);

    const second = await add(account, { category: 'Outils', name: 'Git' });
    const updated = await patch(account, skill.id, { name: ' Go ' });
    expect(updated.status).toBe(200);
    expect(updated.body).toEqual({ ...skill, name: 'Go' });
    const moved = await patch(account, skill.id, { category: ' Backend ' });
    expect(moved.body).toEqual({ ...skill, category: 'Backend', name: 'Go' });
    expect(await list(account)).toEqual([moved.body, second]);

    const reordered = await order(account, [second.id, skill.id]);
    expect(reordered.status).toBe(200);
    expect(reordered.body).toEqual([second, moved.body]);
    expect(await list(account)).toEqual(reordered.body);

    const deleted = await api('delete', path, account);
    expect(deleted.status).toBe(204);
    expect((await api('get', path, account)).status).toBe(404);
    expect(await list(account)).toEqual([second]);
    for (const response of [created, read, updated, reordered, deleted]) {
      expect(response.headers['cache-control']).toBe('no-store');
    }
  });

  it('places a new skill after the last one', async () => {
    const account = await createAccount();
    const [first] = await addNamed(account, 'a', 'b', 'c');
    await api('delete', `${SKILLS}/${first.id}`, account).expect(204);
    await addNamed(account, 'd');
    expect((await list(account)).map(({ name }) => name)).toEqual([
      'b',
      'c',
      'd',
    ]);
  });

  it('accepts both fields at their limit', async () => {
    const body = {
      category: '🎓'.repeat(SKILL_CATEGORY_MAX_LENGTH),
      name: '🚀'.repeat(SKILL_NAME_MAX_LENGTH),
    };
    await expect(add(await createAccount(), body)).resolves.toMatchObject(body);
  });

  it('refuses an invalid field on creation and on change', async () => {
    const account = await createAccount();
    const skill = await add(account);
    const refused: [object, string][] = [
      ...(
        [
          ['category', SKILL_CATEGORY_MAX_LENGTH],
          ['name', SKILL_NAME_MAX_LENGTH],
        ] as const
      ).flatMap(([field, length]) =>
        [
          '',
          '   ',
          'a\nb',
          'a\u0000',
          '\ud800',
          'a'.repeat(length + 1),
          1,
          null,
        ].map((value): [object, string] => [{ [field]: value }, field]),
      ),
      [{ id: 1 }, 'id'],
      [{ position: 0 }, 'position'],
      [{ portfolioId: 1 }, 'portfolioId'],
    ];
    for (const [body, field] of refused) {
      for (const response of [
        await create(account, body),
        await patch(account, skill.id, body),
      ]) {
        expect(response.status, JSON.stringify(body)).toBe(400);
        expect(response.body, JSON.stringify(body)).toMatchObject({ field });
      }
    }
    expect(await list(account)).toEqual([skill]);
  });

  it.each(['category', 'name'])(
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

  it('refuses the same name twice in a category', async () => {
    const [owner, other] = [await createAccount(), await createAccount()];
    await add(owner);
    const second = await add(owner, { name: 'Go' });
    const elsewhere = await add(owner, { category: 'Outils' });
    for (const body of [
      {},
      { name: ' TypeScript ' },
      { name: 'typescript' },
      { name: 'TypéScript' },
    ]) {
      const response = await create(owner, body);
      expect(response.status, JSON.stringify(body)).toBe(409);
      expect(response.body).toEqual(TAKEN);
    }
    for (const [id, body] of [
      [second.id, { name: 'TypeScript' }],
      [elsewhere.id, { category: 'Langages' }],
    ] as const) {
      const response = await patch(owner, id, body);
      expect(response.status).toBe(409);
      expect(response.body).toEqual(TAKEN);
    }
    await patch(owner, second.id, { name: 'GO' }).expect(200);
    expect((await list(owner)).map(({ name }) => name)).toEqual([
      'TypeScript',
      'GO',
      'TypeScript',
    ]);
    await add(other);
  });

  it('keeps one of simultaneous identical creations', async () => {
    const account = await createAccount();
    const responses = await Promise.all(
      Array.from({ length: PARALLEL }, () => create(account)),
    );
    expect(responses.map(({ status }) => status).sort()).toEqual([
      201,
      ...Array<number>(PARALLEL - 1).fill(409),
    ]);
    expect(await stored(account)).toHaveLength(1);
  });

  describe('limit', () => {
    function fill({ portfolioId }: Account, count: number) {
      return database.manager.insert(
        Skill,
        Array.from({ length: count }, (_, position) => ({
          portfolioId,
          category: 'Langages',
          name: `Skill ${position}`,
          position,
        })),
      );
    }

    it('names the number of skills it stops at', async () => {
      const account = await createAccount();
      await fill(account, SKILLS_MAX_COUNT - 1);
      const { id } = await add(account);
      const refused = await create(account, { name: 'one-more' });
      expect(refused.status).toBe(400);
      expect(refused.body).toEqual(LIMIT);
      expect(await stored(account)).toHaveLength(SKILLS_MAX_COUNT);
      await api('delete', `${SKILLS}/${id}`, account).expect(204);
      await add(account, { name: 'one-more' });
    });

    it('lets only one of simultaneous creations take the last place', async () => {
      for (let round = 0; round < ROUNDS; round += 1) {
        const account = await createAccount();
        await fill(account, SKILLS_MAX_COUNT - 1);
        const responses = await Promise.all(
          Array.from({ length: PARALLEL }, (_, index) =>
            create(account, { name: `last-${index}` }),
          ),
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
        expect(await stored(account)).toHaveLength(SKILLS_MAX_COUNT);
      }
    });
  });

  it("treats another account's skill like one that does not exist", async () => {
    const [owner, intruder] = [await createAccount(), await createAccount()];
    const skill = await add(owner);
    await add(intruder, { name: 'Go' });
    const before = await stored(owner);
    const attempts = [`${skill.id}`, '4294967295', '9999999999', 'abc', '0'];
    attempts.push(`0${skill.id}`, `${skill.id}.0`, `${skill.id}%20`);
    for (const id of attempts) {
      const path = `${SKILLS}/${id}`;
      for (const response of [
        await api('get', path, intruder),
        await api('patch', path, intruder).send({ name: 'Stolen' }),
        await api('patch', path, intruder).send({ name: 'Go' }),
        await api('delete', path, intruder),
      ]) {
        expect(response.status, id).toBe(404);
        expect(response.body, id).toEqual(NOT_FOUND);
      }
    }
    expect(await list(intruder)).toMatchObject([{ name: 'Go' }]);
    expect(await stored(owner)).toEqual(before);
  });

  describe('order', () => {
    it('refuses anything but exactly the own skills', async () => {
      const [owner, other] = [await createAccount(), await createAccount()];
      const [a, b, c] = (await addNamed(owner, 'a', 'b', 'c')).map(
        ({ id }) => id,
      );
      const foreign = (await add(other)).id;
      const before = await stored(owner);
      for (const skills of [
        [c, b, foreign],
        [c, b, a, foreign],
        [c, b, 4294967295],
        [c, b],
        [c, b, b],
        [c, b, a, a],
        [],
        [c, b, `${a}`],
        'abc',
      ]) {
        const response = await order(owner, skills);
        expect(response.status, JSON.stringify(skills)).toBe(400);
        expect(response.body).toEqual(BAD_ORDER);
      }
      expect(await stored(owner)).toEqual(before);
      await expect(stored(other)).resolves.toMatchObject([
        { id: foreign, position: 0 },
      ]);
    });

    it('orders the categories and their skills on the published page', async () => {
      const account = await createAccount();
      const alpha = await add(account, { category: 'First', name: 'Alpha' });
      const bravo = await add(account, { category: 'Second', name: 'Bravo' });
      const charlie = await add(account, {
        category: 'First',
        name: 'Charlie',
      });
      await publish(account);
      const shown = async () =>
        (await aboutPage(account)).match(/First|Second|Alpha|Bravo|Charlie/g);
      expect(await shown()).toEqual([
        'First',
        'Alpha',
        'Charlie',
        'Second',
        'Bravo',
      ]);
      await order(account, [bravo.id, charlie.id, alpha.id]).expect(200);
      expect(await shown()).toEqual([
        'Second',
        'Bravo',
        'First',
        'Charlie',
        'Alpha',
      ]);
    });

    it('is not half applied when a write fails in the middle', async () => {
      const account = await createAccount();
      const [a, b, c] = (await addNamed(account, 'a', 'b', 'c')).map(
        ({ id }) => id,
      );
      const before = await stored(account);
      const log = vi
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);
      await database.query(
        `ALTER TABLE skills ADD CONSTRAINT ck_test_order CHECK (name <> 'a' OR position <> 1)`,
      );
      try {
        const response = await order(account, [c, a, b]);
        expect(response.status).toBe(500);
        expect(response.body).toEqual({ error: 'Internal server error' });
        expect(log).toHaveBeenCalledWith('Unexpected error: QueryFailedError');
      } finally {
        await database.query(
          'ALTER TABLE skills DROP CONSTRAINT ck_test_order',
        );
      }
      expect(await stored(account)).toEqual(before);
    });
  });

  describe.each(['signature', 'minimal'])(
    'script tags on the %s template',
    (template) => {
      it('are displayed as text', async () => {
        const account = await createAccount(template);
        await add(account, {
          category: `${SCRIPT} category`,
          name: `${SCRIPT} n`,
        });
        await publish(account);

        for (const lang of ['fr', 'en']) {
          const page = await aboutPage(account, { lang });
          expect(page).not.toContain(SCRIPT);
          expect(page).toContain(`${ESCAPED_SCRIPT} category`);
          expect(page).toContain(`${ESCAPED_SCRIPT} n<`);
        }
      });
    },
  );
});
