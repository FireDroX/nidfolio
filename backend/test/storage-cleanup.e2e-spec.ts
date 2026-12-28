import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { text } from 'node:stream/consumers';
import type { DataSource } from 'typeorm';
import { StorageUnavailableException } from '../src/common/exceptions/storage/storage-unavailable.exception.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { Project } from '../src/projects/entities/project.entity.js';
import { createPublicId } from '../src/projects/public-id.js';
import { StorageIdentity } from '../src/storage/cleanup/entities/storage-identity.entity.js';
import { TypeOrmStorageReferenceRepository } from '../src/storage/cleanup/persistence/typeorm.storage-reference.repository.js';
import { ErrorTrackerService } from '../src/monitoring/services/error-tracker.service.js';
import {
  MARKER_KEY,
  StorageCleanupService,
} from '../src/storage/cleanup/services/storage-cleanup.service.js';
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
      app.get(ErrorTrackerService),
    ).run();
  }

  async function keys(): Promise<string[]> {
    return (await storage.listKeys(''))
      .filter((key) => key !== MARKER_KEY)
      .sort();
  }

  async function marker(): Promise<string | null> {
    if ((await storage.listKeys(MARKER_KEY)).length === 0) {
      return null;
    }
    const stream = await storage.openStream(MARKER_KEY);
    return text(stream);
  }

  async function mark(content?: string): Promise<void> {
    const identity = content ?? (await references.findStorageIdentity())!;
    await storage.upload(MARKER_KEY, Buffer.from(identity), 'text/plain');
  }

  function unmark(): Promise<void> {
    return storage.deleteMany([MARKER_KEY]);
  }

  async function expectNothingDeleted(): Promise<void> {
    const before = await keys();
    await cleanup();
    await cleanup();
    expect(await keys()).toEqual(before);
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
      database.getRepository(StorageIdentity),
    );
    app = await createTestApp({ origins: {} });
  });

  beforeEach(async () => {
    await database.manager.deleteAll(User);
    await emptyBucket();
    await mark();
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

  it('has a random identity from the migrations', async () => {
    expect(await references.findStorageIdentity()).toMatch(/^[0-9a-f]{64}$/);
  });

  it('claims an unmarked bucket, then cleans its later orphans', async () => {
    const gone = await createPortfolio();
    const kept = await createPortfolio();
    const later = [gone, kept].flatMap(({ unknown, orphans }) => [
      ...unknown,
      ...orphans,
    ]);
    await storage.deleteMany(later);
    await unmark();
    const before = await keys();

    await cleanup();
    expect(await keys()).toEqual(before);
    expect(await marker()).toBe(await references.findStorageIdentity());

    await put(...later);
    await database.manager.delete(User, gone.userId);
    const expected = [...kept.used, ...kept.unknown].sort();
    await cleanup();
    expect(await keys()).toEqual(expected);
    await cleanup();
    expect(await keys()).toEqual(expected);
  });

  it('deletes nothing from a foreign bucket with the same portfolio ids', async () => {
    const { id } = await createPortfolio();
    await emptyBucket();
    const folder = `portfolios/${id}/projects/${createPublicId()}`;
    await put(
      `portfolios/${id}/avatar-theirs.png`,
      `${folder}/image-theirs.png`,
      `${folder}/bundle-theirs/index.html`,
    );
    await expectNothingDeleted();
    expect(await marker()).toBeNull();
  });

  async function createCompleteBucket() {
    const portfolio = await createPortfolio();
    await storage.deleteMany([...portfolio.unknown, ...portfolio.orphans]);
    await unmark();
    return portfolio;
  }

  it('does not claim a bucket that also holds the files of another database', async () => {
    const { id } = await createCompleteBucket();
    const folder = `portfolios/${id}/projects/${createPublicId()}`;
    await put(
      `portfolios/${id}/avatar-theirs.png`,
      `${folder}/image-theirs.png`,
      `${folder}/bundle-theirs/index.html`,
    );
    const warn = vi.spyOn(Logger.prototype, 'warn');
    await expectNothingDeleted();
    expect(await marker()).toBeNull();
    expect(warn).toHaveBeenCalledWith(
      'Storage not claimed, nothing deleted: files in it that this database does not reference: 3',
    );
  });

  it.each([
    ['a recent file', 0, (id: number) => `portfolios/${id}/avatar-new.png`],
    [
      'a file of an unknown name',
      DAY_AND_MORE_MS,
      (id: number) => `portfolios/${id}/notes.txt`,
    ],
    [
      'a file under an unreadable key',
      DAY_AND_MORE_MS,
      () => 'portfolios/abc/avatar-odd.png',
    ],
  ])('does not claim while %s is unexplained', async (_case, age, key) => {
    const { id } = await createCompleteBucket();
    await put(key(id));
    const before = await keys();
    await cleanup(age);
    await cleanup(age);
    expect(await keys()).toEqual(before);
    expect(await marker()).toBeNull();
  });

  it('does not claim a bucket without a referenced bundle', async () => {
    const { userId } = await createPortfolio();
    await database.manager.delete(User, userId);
    await unmark();
    await expectNothingDeleted();
    expect(await marker()).toBeNull();
  });

  it('deletes nothing when the marker is of another database', async () => {
    await createPortfolio();
    const foreign = 'f'.repeat(64);
    await mark(foreign);
    const warn = vi.spyOn(Logger.prototype, 'warn');
    await expectNothingDeleted();
    expect(await marker()).toBe(foreign);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('deletes nothing when the marker cannot be read', async () => {
    await createPortfolio();
    await unmark();
    vi.spyOn(storage, 'openStream').mockRejectedValue(
      new StorageUnavailableException(),
    );
    await expectNothingDeleted();
    expect(await storage.listKeys(MARKER_KEY)).toEqual([]);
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

  it.each([
    'findNextPortfolioId',
    'findReferences',
    'findStorageIdentity',
    'findBundleKeys',
  ] as const)(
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
    expect(await marker()).not.toBeNull();
  });
});
