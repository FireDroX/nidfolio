import type { DataSource } from 'typeorm';
import { ChangePlanLimits1798116300000 } from '../src/database/migrations/1798116300000-ChangePlanLimits.js';
import { ReserveSignatureToPro1798400000000 } from '../src/database/migrations/1798400000000-ReserveSignatureToPro.js';
import { AddArumTemplate1798600000000 } from '../src/database/migrations/1798600000000-AddArumTemplate.js';
import { Plan } from '../src/plans/entities/plan.entity.js';
import { openTestDatabase } from './support/test-database.js';

const CHECK_FAILED = /CONSTRAINT `ck_\w+` failed/;
const PLANS = [
  {
    code: 'free',
    maxProjects: 5,
    maxBundleBytes: '52428800',
    maxStorageBytes: '104857600',
  },
  {
    code: 'pro',
    maxProjects: null,
    maxBundleBytes: '262144000',
    maxStorageBytes: '524288000',
  },
];

describe('database schema', () => {
  let database: DataSource;
  let templateId: number;
  let nextUser = 0;

  async function createUser(): Promise<number> {
    nextUser += 1;
    const result: { insertId: number } = await database.query(
      'INSERT INTO users (email) VALUES (?)',
      [`schema-${nextUser}@example.org`],
    );
    return result.insertId;
  }

  async function createPortfolio(username: string): Promise<number> {
    const userId = await createUser();
    const result: { insertId: number } = await database.query(
      'INSERT INTO portfolios (user_id, username, display_name, headline, template_id) VALUES (?, ?, ?, ?, ?)',
      [userId, username, 'Test', '{"fr":"Test"}', templateId],
    );
    return result.insertId;
  }

  function addLink(portfolioId: number, url: string): Promise<unknown> {
    return database.query(
      "INSERT INTO links (portfolio_id, kind, label, url) VALUES (?, 'other', 'Test', ?)",
      [portfolioId, url],
    );
  }

  function readPlans(): Promise<Plan[]> {
    return database.manager.find(Plan, { order: { code: 'ASC' } });
  }

  function addProject(portfolioId: number, slug: string): Promise<unknown> {
    return database.query(
      "INSERT INTO projects (public_id, portfolio_id, slug, source, name, description, demo_url) VALUES (?, ?, ?, 'link', 'Test', '{}', 'https://example.org')",
      [crypto.randomUUID().replaceAll('-', '').slice(0, 16), portfolioId, slug],
    );
  }

  beforeAll(async () => {
    database = await openTestDatabase();
    const [template]: { id: number }[] = await database.query(
      "SELECT id FROM templates WHERE slug = 'signature'",
    );
    templateId = template.id;
  });

  afterAll(async () => {
    await database.query("DELETE FROM users WHERE email LIKE 'schema-%'");
    await database.destroy();
  });

  it.each(['firedrox', 'abc', 'a-1', 'a'.repeat(30)])(
    'accepts the username %j',
    async (username) => {
      await expect(createPortfolio(username)).resolves.toBeGreaterThan(0);
    },
  );

  it.each([
    'Adrien',
    'a/b',
    'abc-',
    '-abc',
    'abc\n',
    'ab',
    'a b',
    'abz\\z',
    '_api',
  ])('refuses the username %j', async (username) => {
    await expect(createPortfolio(username)).rejects.toThrow(CHECK_FAILED);
  });

  it('refuses two portfolios with the same username', async () => {
    await createPortfolio('unique-name');
    await expect(createPortfolio('unique-name')).rejects.toThrow(/Duplicate/);
  });

  it('only accepts https links', async () => {
    const portfolioId = await createPortfolio('with-links');
    await expect(
      addLink(portfolioId, 'https://example.org'),
    ).resolves.toBeDefined();
    for (const url of [
      'javascript:alert(1)',
      'http://example.org',
      ' https://example.org',
    ]) {
      await expect(addLink(portfolioId, url)).rejects.toThrow(CHECK_FAILED);
    }
  });

  it('checks project slugs', async () => {
    const portfolioId = await createPortfolio('with-projects');
    await expect(addProject(portfolioId, 'my-game')).resolves.toBeDefined();
    for (const slug of ['My-Game', '../x', 'game-', 'game\n']) {
      await expect(addProject(portfolioId, slug)).rejects.toThrow(CHECK_FAILED);
    }
  });

  it('refuses a static project without files', async () => {
    const portfolioId = await createPortfolio('without-files');
    await expect(
      database.query(
        "INSERT INTO projects (public_id, portfolio_id, slug, source, name, description) VALUES ('abcdefgh12345678', ?, 'game', 'static', 'Game', '{}')",
        [portfolioId],
      ),
    ).rejects.toThrow(CHECK_FAILED);
  });

  it('deletes the portfolio and its content with the account', async () => {
    const portfolioId = await createPortfolio('to-delete');
    await addLink(portfolioId, 'https://example.org');
    await database.query(
      'DELETE users FROM users JOIN portfolios ON portfolios.user_id = users.id WHERE portfolios.id = ?',
      [portfolioId],
    );
    const [{ total }]: { total: string }[] = await database.query(
      'SELECT COUNT(*) AS total FROM links WHERE portfolio_id = ?',
      [portfolioId],
    );
    expect(Number(total)).toBe(0);
  });

  it('seeds the plans and the templates', async () => {
    const templates: unknown = await database.query(
      'SELECT slug FROM templates ORDER BY slug',
    );
    await expect(readPlans()).resolves.toEqual(PLANS);
    expect(templates).toEqual(
      ['arum', 'bureau', 'commit', 'minimal', 'neon', 'nuage', 'signature'].map(
        (slug) => ({ slug }),
      ),
    );
  });

  it('reserves the signature template to the pro plan', async () => {
    const migration = new ReserveSignatureToPro1798400000000();
    const runner = database.createQueryRunner();
    const readMinPlans = () =>
      database.query(
        "SELECT slug, min_plan FROM templates WHERE slug IN ('minimal', 'signature') ORDER BY slug",
      );
    try {
      await migration.up(runner);
      await expect(readMinPlans()).resolves.toEqual([
        { slug: 'minimal', min_plan: 'free' },
        { slug: 'signature', min_plan: 'pro' },
      ]);
      await migration.down(runner);
      await expect(readMinPlans()).resolves.toEqual([
        { slug: 'minimal', min_plan: 'free' },
        { slug: 'signature', min_plan: 'free' },
      ]);
    } finally {
      await runner.release();
    }
  });

  it('adds the arum template to the pro plan', async () => {
    const migration = new AddArumTemplate1798600000000();
    const runner = database.createQueryRunner();
    const readArum = () =>
      database.query(
        "SELECT name, min_plan FROM templates WHERE slug = 'arum'",
      );
    try {
      await migration.down(runner);
      await expect(readArum()).resolves.toEqual([]);
      await migration.up(runner);
      await expect(readArum()).resolves.toEqual([
        { name: 'Arum', min_plan: 'pro' },
      ]);
    } finally {
      await database.query("UPDATE templates SET min_plan = 'free'");
      await runner.release();
    }
  });

  it('restores the old plan limits when the change is reverted', async () => {
    const migration = new ChangePlanLimits1798116300000();
    const runner = database.createQueryRunner();
    try {
      await migration.down(runner);
      await expect(readPlans()).resolves.toEqual([
        {
          code: 'free',
          maxProjects: 5,
          maxBundleBytes: '26214400',
          maxStorageBytes: '104857600',
        },
        {
          code: 'pro',
          maxProjects: null,
          maxBundleBytes: '104857600',
          maxStorageBytes: '2147483648',
        },
      ]);
    } finally {
      await migration.up(runner);
      await runner.release();
    }
    await expect(readPlans()).resolves.toEqual(PLANS);
  });
});
