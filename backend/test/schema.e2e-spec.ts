import { DataSource } from 'typeorm';
import dataSource from '../src/config/data-source.js';

const CHECK_FAILED = /CONSTRAINT `ck_\w+` failed/;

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

  function addProject(portfolioId: number, slug: string): Promise<unknown> {
    return database.query(
      "INSERT INTO projects (public_id, portfolio_id, slug, source, name, description, demo_url) VALUES (?, ?, ?, 'link', 'Test', '{}', 'https://example.org')",
      [crypto.randomUUID().replaceAll('-', '').slice(0, 16), portfolioId, slug],
    );
  }

  beforeAll(async () => {
    dataSource.setOptions({
      database: process.env.DB_DATABASE,
      entities: [],
      migrations: [],
    });
    database = await dataSource.initialize();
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

  it('seeds the plans and the two templates', async () => {
    const plans: unknown = await database.query(
      'SELECT code FROM plans ORDER BY code',
    );
    const templates: unknown = await database.query(
      'SELECT slug FROM templates ORDER BY slug',
    );
    expect(plans).toEqual([{ code: 'free' }, { code: 'pro' }]);
    expect(templates).toEqual([{ slug: 'minimal' }, { slug: 'signature' }]);
  });
});
