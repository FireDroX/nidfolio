import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import path from 'node:path';
import type { Client } from 'minio';
import type { ArchiveLimits } from '../src/archives/archives.interface.js';
import { ArchivesService } from '../src/archives/services/archives.service.js';
import { StorageUnavailableException } from '../src/common/exceptions/storage/storage-unavailable.exception.js';
import type { StorageService } from '../src/storage/services/storage.service.js';
import {
  createStorageClient,
  readStorageSettings,
} from '../src/storage/storage.client.js';
import {
  type ArchiveWorkspace,
  openArchiveWorkspace,
} from './support/archive-workspace.js';
import { openTestStorage } from './support/test-storage.js';
import { buildZip } from './support/zip-builder.js';

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof fs>();
  return { ...actual, createReadStream: vi.fn(actual.createReadStream) };
});

const disk = await vi.importActual<typeof fs>('node:fs');

function breakNextStream(): void {
  vi.mocked(fs.createReadStream).mockImplementationOnce((path) =>
    disk.createReadStream(path, {
      fs: {
        open: (...args: unknown[]) => {
          const done = args.at(-1) as (error: Error) => void;
          process.nextTick(done, new Error('open refused'));
        },
        read: disk.read,
        close: disk.close,
      },
    }),
  );
}

const LIMITS: ArchiveLimits = {
  archiveBytes: 1024 * 1024,
  extractedBytes: 1024 * 1024,
  files: 20,
  pathLength: 200,
};

const FILES = [
  ['index.html', 'text/html; charset=utf-8', '<title>Game</title>'],
  ['js/game.js', 'text/javascript; charset=utf-8', 'let score = 0;'],
  ['game.wasm', 'application/wasm', '\0asm'],
  ['assets/é & <x> #1 %20 +?.txt', 'text/plain; charset=utf-8', 'x'],
] as const;

const ZIP = buildZip(FILES.map(([name, , content]) => ({ name, content })));

describe('archives on the real storage', () => {
  const prefix = `archives-e2e/${randomUUID()}`;
  let workspace: ArchiveWorkspace;
  let storage: StorageService;
  let client: Client;
  let bucket: string;

  beforeAll(async () => {
    storage = await openTestStorage();
    const settings = readStorageSettings((key) => process.env[key]);
    client = createStorageClient(settings);
    bucket = settings.bucket;
  });

  beforeEach(async () => {
    workspace = await openArchiveWorkspace();
  });

  afterEach(async () => {
    await storage.deleteMany(await storage.listKeys(`${prefix}/`));
    await workspace.close();
  });

  it('stores a valid archive with its types', async () => {
    const service = new ArchivesService(storage);
    const archive = await workspace.write(ZIP);
    const { key, bytes } = await service.store(archive, prefix, LIMITS);

    expect(key.startsWith(`${prefix}/bundle-`)).toBe(true);
    expect(bytes).toBe(
      FILES.reduce((sum, [, , content]) => sum + content.length, 0),
    );
    expect((await storage.listKeys(`${key}/`)).sort()).toEqual(
      FILES.map(([name]) => `${key}/${name}`).sort(),
    );
    for (const [name, type, content] of FILES) {
      const { size, metaData } = await client.statObject(
        bucket,
        `${key}/${name}`,
      );
      expect([size, metaData['content-type']]).toEqual([
        Buffer.byteLength(content),
        type,
      ]);
    }
    expect(await workspace.leftovers()).toEqual([]);
  });

  it('leaves no file when an upload fails', async () => {
    const uploadFile = storage.uploadFile.bind(storage);
    const uploaded: number[] = [];
    let count = 0;
    const failing: StorageService = Object.assign(
      Object.create(storage) as StorageService,
      {
        async uploadFile(key: string, source: string, type: string) {
          count += 1;
          if (count === 3) {
            uploaded.push((await storage.listKeys(`${prefix}/`)).length);
            await uploadFile(key, path.join(workspace.root, 'none'), type);
          }
          await uploadFile(key, source, type);
        },
      },
    );
    const archive = await workspace.write(ZIP);

    await expect(
      new ArchivesService(failing).store(archive, prefix, LIMITS),
    ).rejects.toThrow(StorageUnavailableException);

    expect(uploaded).toEqual([2]);
    expect(await storage.listKeys(`${prefix}/`)).toEqual([]);
    expect(await workspace.leftovers()).toEqual([]);
  });

  it('leaves no file when an empty file cannot be read', async () => {
    const uploadFile = storage.uploadFile.bind(storage);
    const uploaded: number[] = [];
    const failing: StorageService = Object.assign(
      Object.create(storage) as StorageService,
      {
        async uploadFile(key: string, source: string, type: string) {
          if (key.endsWith('/empty.css')) {
            uploaded.push((await storage.listKeys(`${prefix}/`)).length);
            breakNextStream();
          }
          await uploadFile(key, source, type);
        },
      },
    );
    const archive = await workspace.write(
      buildZip([
        { name: 'index.html', content: '<title>Game</title>' },
        { name: 'empty.css' },
      ]),
    );

    await expect(
      new ArchivesService(failing).store(archive, prefix, LIMITS),
    ).rejects.toThrow(StorageUnavailableException);

    expect(uploaded).toEqual([1]);
    expect(await storage.listKeys(`${prefix}/`)).toEqual([]);
    expect(await workspace.leftovers()).toEqual([]);
  });
});
