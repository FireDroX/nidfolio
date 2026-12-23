import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { DataSource } from 'typeorm';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { Project } from '../src/projects/entities/project.entity.js';
import { createPublicId } from '../src/projects/public-id.js';
import { TypeOrmStorageReferenceRepository } from '../src/storage/cleanup/persistence/typeorm.storage-reference.repository.js';
import { StorageCleanupService } from '../src/storage/cleanup/services/storage-cleanup.service.js';
import type { StorageService } from '../src/storage/services/storage.service.js';
import { Template } from '../src/templates/entities/template.entity.js';
import { User } from '../src/users/entities/user.entity.js';
import { createTestApp } from './support/create-test-app.js';
import { openTestDatabase } from './support/test-database.js';
import { openTestStorage } from './support/test-storage.js';

const DAY_AND_MORE_MS = 25 * 60 * 60 * 1000;
const FOREIGN = 'elsewhere/portfolios/1/avatar-x.png';

describe('storage cleanup', () => {
  let app: NestExpressApplication;
  let database: DataSource;
  let storage: StorageService;
  let references: TypeOrmStorageReferenceRepository;
  let accounts = 0;

  function cleanup(age = DAY_AND_MORE_MS): Promise<void> {
    return new StorageCleanupService(
      references,
      storage,
      () => new Date(Date.now() + age),
    ).run();
  }

  async function keys(): Promise<string[]> {
    return (await storage.listKeys('')).sort();
  }

  async function put(...added: string[]): Promise<void> {
    for (const key of added) {
      await storage.upload(key, Buffer.from('x'), 'text/plain');
    }
  }

  async function createPortfolio() {
    accounts += 1;
    const user = await database.manager.save(User, {
      email: `cleanup-${accounts}@example.org`,
    });
    const template = await database.manager.findOneByOrFail(Template, {
      slug: 'minimal',
    });
    const { id } = await database.manager.save(Portfolio, {
      userId: user.id,
      username: `cleanup-${accounts}`,
      displayName: 'Cleanup',
      headline: { fr: 'x' },
      templateId: template.id,
      config: { version: 1 },
    });
    const publicId = createPublicId();
    const folder = `portfolios/${id}/projects/${publicId}`;
    const avatar = `portfolios/${id}/avatar-used.png`;
    const image = `${folder}/image-used.png`;
    const bundle = `${folder}/bundle-used`;
    await database.manager.update(Portfolio, id, { avatarKey: avatar });
    await database.manager.save(Project, {
      publicId,
      portfolioId: id,
      slug: 'game',
      source: 'static',
      name: 'Game',
      description: {},
      stack: [],
      contributors: [],
      imageKey: image,
      bundleKey: bundle,
    });
    const used = [avatar, image, `${bundle}/index.html`, `${bundle}/js/a.js`];
    const unknown = [`portfolios/${id}/notes.txt`, `${folder}/other.bin`];
    const orphans = [
      `portfolios/${id}/avatar-old.png`,
      `${folder}/image-old.png`,
      `${folder}/bundle-old/index.html`,
      `${folder}/bundle-used-not/index.html`,
    ];
    await put(...used, ...unknown, ...orphans);
    return { id, userId: user.id, used, unknown, orphans };
  }

  async function emptyBucket(): Promise<void> {
    await storage.deleteMany(await storage.listKeys(''));
  }

  beforeAll(async () => {
    database = await openTestDatabase();
    storage = await openTestStorage();
    references = new TypeOrmStorageReferenceRepository(
      database.getRepository(Portfolio),
      database.getRepository(Project),
    );
    app = await createTestApp({ origins: {} });
  });

  beforeEach(async () => {
    await database.manager.deleteAll(User);
    await emptyBucket();
  });

  afterEach(() => vi.restoreAllMocks());

  afterAll(async () => {
    await emptyBucket();
    await database.manager.deleteAll(User);
    await app.close();
    await database.destroy();
  });

  it('is part of the application', () => {
    expect(app.get(StorageCleanupService)).toBeDefined();
  });

  it('deletes old orphans only, and can run again', async () => {
    const gone = await createPortfolio();
    const kept = await createPortfolio();
    await database.manager.delete(User, gone.userId);
    await put(FOREIGN);
    const expected = [...kept.used, ...kept.unknown, FOREIGN].sort();

    await cleanup();
    expect(await keys()).toEqual(expected);
    await cleanup();
    expect(await keys()).toEqual(expected);
  });

  it('does not touch recent files', async () => {
    const gone = await createPortfolio();
    await database.manager.delete(User, gone.userId);
    const before = await keys();
    await cleanup(0);
    expect(await keys()).toEqual(before);
  });

  it('deletes nothing from a bucket of another database', async () => {
    const gone = await createPortfolio();
    await database.manager.delete(User, gone.userId);
    await put(`portfolios/${gone.id + 1}/avatar-x.png`);
    const before = await keys();
    const warn = vi.spyOn(Logger.prototype, 'warn');
    await cleanup();
    expect(await keys()).toEqual(before);
    expect(warn).toHaveBeenCalledOnce();
  });

  it.each(['findNextPortfolioId', 'findReferences'] as const)(
    'deletes nothing when the database fails at %s',
    async (method) => {
      const { userId } = await createPortfolio();
      await database.manager.delete(User, userId);
      const before = await keys();
      vi.spyOn(references, method).mockRejectedValue(new Error('down'));
      await cleanup();
      expect(await keys()).toEqual(before);
    },
  );

  it('deletes nothing when the database fails after the listing', async () => {
    const { userId } = await createPortfolio();
    await database.manager.delete(User, userId);
    const before = await keys();
    const find = references.findReferences.bind(references);
    const spy = vi
      .spyOn(references, 'findReferences')
      .mockImplementationOnce(find)
      .mockRejectedValue(new Error('down'));
    await cleanup();
    expect(spy).toHaveBeenCalledTimes(2);
    expect(await keys()).toEqual(before);
  });

  it('skips while another one holds the lock', async () => {
    const { userId, orphans } = await createPortfolio();
    await database.manager.delete(User, userId);
    const before = await keys();
    expect(orphans).not.toEqual([]);
    const ran = await references.withLock(async () => {
      await cleanup();
      expect(await keys()).toEqual(before);
    });
    expect(ran).toBe(true);
    await cleanup();
    expect(await keys()).toEqual([]);
  });
});
