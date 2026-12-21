import type { DataSource } from 'typeorm';
import type { DemoSeeder } from '../src/database/demo/demo.seeder.js';
import { STUDENT_PORTFOLIO } from '../src/database/demo/student.portfolio.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { Project } from '../src/projects/entities/project.entity.js';
import type { StorageService } from '../src/storage/services/storage.service.js';
import { User } from '../src/users/entities/user.entity.js';
import {
  type DemoContent,
  DEMOS,
  openDemoContent,
} from './support/seed-demos.js';

const TABLES = [
  'users',
  'portfolios',
  'links',
  'path_steps',
  'skills',
  'projects',
];

describe('demo data', () => {
  let content: DemoContent;
  let database: DataSource;
  let storage: StorageService;
  let seeder: DemoSeeder;

  async function snapshot(): Promise<unknown> {
    const counts: Record<string, unknown> = {};
    for (const table of TABLES) {
      counts[table] = await database.query(
        `SELECT COUNT(*) AS total FROM ${table}`,
      );
    }
    const projects = await database.manager.find(Project, {
      select: { publicId: true, slug: true, bundleKey: true, imageKey: true },
      order: { id: 'ASC' },
    });
    const files = await storage.listKeys('portfolios/');
    return { counts, projects, files: files.sort() };
  }

  beforeAll(async () => {
    content = await openDemoContent();
    ({ database, storage, seeder } = content);
  });

  afterAll(() => content.close());

  it('publishes both portfolios with three to five projects', async () => {
    for (const { profile, template } of DEMOS) {
      const portfolio = await database.manager.findOneOrFail(Portfolio, {
        where: { username: profile.username },
        relations: { template: true },
      });
      const projects = await database.manager.findBy(Project, {
        portfolioId: portfolio.id,
      });
      expect(portfolio.status).toBe('published');
      expect(portfolio.template.slug).toBe(template);
      expect(portfolio.headline).toEqual(profile.headline);
      expect(projects.length).toBeGreaterThanOrEqual(3);
      expect(projects.length).toBeLessThanOrEqual(5);
    }
  });

  it('turns the achievements on for one of them only', async () => {
    for (const [username, config] of [
      ['firedrox', { version: 1, achievements: true }],
      ['demo', { version: 1 }],
    ] as const) {
      const portfolio = await database.manager.findOneByOrFail(Portfolio, {
        username,
      });
      expect(portfolio.config).toEqual(config);
    }
  });

  it('stores the files of each playable project under its bundle key', async () => {
    const projects = await database.manager.findBy(Project, {
      source: 'static',
    });
    expect(projects).toHaveLength(2);
    for (const { bundleKey, bundleBytes } of projects) {
      const files = await storage.listKeys(`${bundleKey}/`);
      expect(files).toContain(`${bundleKey}/index.html`);
      const sizes = await Promise.all(
        files.map(async (key) => (await storage.stat(key)).size),
      );
      expect(sizes.reduce((sum, size) => sum + size, 0)).toBe(
        Number(bundleBytes),
      );
    }
  });

  it('can be replayed without duplicates', async () => {
    const before = await snapshot();
    await content.seedAll();
    expect(await snapshot()).toEqual(before);
  });

  it('removes files that are no longer used', async () => {
    const { id } = await database.manager.findOneByOrFail(Portfolio, {
      username: 'demo',
    });
    const oldKey = `portfolios/${id}/projects/old/image.webp`;
    await storage.upload(oldKey, Buffer.from('old'), 'image/webp');
    await seeder.seed(STUDENT_PORTFOLIO);
    expect(await storage.listKeys(oldKey)).toEqual([]);
  });

  it('never overwrites the portfolio of a real account', async () => {
    const owner = await database.manager.save(User, {
      email: 'owner@example.org',
    });
    await expect(
      seeder.seed({
        ...STUDENT_PORTFOLIO,
        accountEmail: 'other@demo.invalid',
      }),
    ).rejects.toThrow('belongs to a real account');
    await database.manager.delete(User, owner.id);
  });
});
