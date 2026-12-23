import { Logger } from '@nestjs/common';
import { Readable } from 'node:stream';
import { setImmediate } from 'node:timers/promises';
import type { MockInstance } from 'vitest';
import { MemoryStorage } from '../../../../test/support/memory-storage.js';
import { StorageUnavailableException } from '../../../common/exceptions/storage/storage-unavailable.exception.js';
import { STORAGE_TIMEOUT_MS } from '../../with-time-limit.js';
import type { StorageReferenceRepository } from '../persistence/storage-reference.repository.js';
import {
  CLEANUP_BATCH_SIZE,
  CLEANUP_INTERVAL_MS,
  FIRST_CLEANUP_DELAY_MS,
  GRACE_PERIOD_MS,
  MARKER_KEY,
  MAX_ORPHANS_PER_RUN,
  StorageCleanupService,
} from './storage-cleanup.service.js';

const NOW = new Date('2026-06-01T12:00:00Z');
const OLD = new Date(NOW.getTime() - GRACE_PERIOD_MS);
const RECENT = new Date(OLD.getTime() + 1);
const PROJECT = 'portfolios/1/projects/abcdefgh12345678';
const IDENTITY = 'a'.repeat(64);
const FOREIGN_IDENTITY = 'b'.repeat(64);
const KEPT = [
  'portfolios/1/avatar-used.png',
  `${PROJECT}/image-used.png`,
  `${PROJECT}/bundle-used/index.html`,
  `${PROJECT}/bundle-used/js/game.js`,
  'portfolios/1/notes.txt',
  'portfolios/1/projects/abcdefgh12345678/other.bin',
  'portfolios/01/avatar-odd.png',
  'portfolios/abc/avatar-odd.png',
  'templates/preview.png',
];
const ORPHANS = [
  'portfolios/1/avatar-old.png',
  `${PROJECT}/image-old.png`,
  `${PROJECT}/bundle-old/index.html`,
  `${PROJECT}/bundle-used-not/index.html`,
  'portfolios/2/anything/at/all',
];

describe('StorageCleanupService', () => {
  const references = {
    withLock: vi.fn(),
    findNextPortfolioId: vi.fn(),
    findReferences: vi.fn(),
    findStorageIdentity: vi.fn(),
    findBundleKeys: vi.fn(),
  } satisfies StorageReferenceRepository;
  let storage: MemoryStorage;
  let service: StorageCleanupService;
  let logs: Record<'log' | 'warn' | 'error', MockInstance>;

  async function put(
    key: string,
    lastModified: Date | undefined = OLD,
    content = 'x',
  ) {
    await storage.upload(key, Buffer.from(content), 'text/plain');
    storage.objects.get(key)!.lastModified = lastModified;
  }

  function keys(): string[] {
    return [...storage.objects.keys()]
      .filter((key) => key !== MARKER_KEY)
      .sort();
  }

  function marker(): string | undefined {
    return storage.objects.get(MARKER_KEY)?.content.toString();
  }

  function mark(content: string): Promise<void> {
    return put(MARKER_KEY, OLD, content);
  }

  function unmark(): void {
    storage.objects.delete(MARKER_KEY);
  }

  async function fill() {
    for (const key of [...KEPT, ...ORPHANS]) {
      await put(key);
    }
  }

  beforeEach(async () => {
    vi.resetAllMocks();
    logs = {
      log: vi.spyOn(Logger.prototype, 'log').mockReturnValue(),
      warn: vi.spyOn(Logger.prototype, 'warn').mockReturnValue(),
      error: vi.spyOn(Logger.prototype, 'error').mockReturnValue(),
    };
    references.withLock.mockImplementation(
      async (operation: () => Promise<void>) => {
        await operation();
        return true;
      },
    );
    references.findNextPortfolioId.mockResolvedValue(3);
    references.findStorageIdentity.mockResolvedValue(IDENTITY);
    references.findBundleKeys.mockResolvedValue([`${PROJECT}/bundle-used`]);
    references.findReferences.mockImplementation((ids: number[]) =>
      Promise.resolve(
        new Map(
          ids.includes(1)
            ? [
                [
                  1,
                  [
                    'portfolios/1/avatar-used.png',
                    `${PROJECT}/image-used.png`,
                    `${PROJECT}/bundle-used`,
                  ],
                ],
              ]
            : [],
        ),
      ),
    );
    storage = new MemoryStorage();
    service = new StorageCleanupService(references, storage, () => NOW);
    await mark(IDENTITY);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('deletes old orphans and nothing else, twice over', async () => {
    await fill();
    await put('portfolios/2/recent', RECENT);
    await put('portfolios/2/undated', undefined);
    storage.objects.get('portfolios/2/undated')!.lastModified = undefined;
    const kept = [...KEPT, 'portfolios/2/recent', 'portfolios/2/undated'];
    await service.run();
    expect(keys()).toEqual([...kept].sort());
    expect(logs.log).toHaveBeenCalledWith(
      `Storage cleanup: ${ORPHANS.length} files deleted`,
    );
    await service.run();
    expect(keys()).toEqual([...kept].sort());
    expect(marker()).toBe(IDENTITY);
  });

  it.each([3, null])(
    'deletes nothing when the next portfolio is %s',
    async (next) => {
      await fill();
      await put('portfolios/3/unknown', RECENT);
      references.findNextPortfolioId.mockResolvedValue(next);
      const before = keys();
      await service.run();
      expect(keys()).toEqual(before);
      expect(logs.warn).toHaveBeenCalledOnce();
    },
  );

  it('keeps what became referenced since the listing', async () => {
    await put('portfolios/1/avatar-late.png');
    references.findReferences
      .mockResolvedValueOnce(new Map([[1, []]]))
      .mockResolvedValueOnce(new Map([[1, ['portfolios/1/avatar-late.png']]]));
    await service.run();
    expect(keys()).toEqual(['portfolios/1/avatar-late.png']);
  });

  it.each([1, 2])('deletes nothing when query %s fails', async (call) => {
    await fill();
    const before = keys();
    const read = references.findReferences.getMockImplementation() as (
      ids: number[],
    ) => Promise<Map<number, string[]>>;
    let calls = 0;
    references.findReferences.mockImplementation((ids: number[]) =>
      ++calls === call ? Promise.reject(new Error('down')) : read(ids),
    );
    await expect(service.run()).resolves.toBeUndefined();
    expect(keys()).toEqual(before);
    expect(logs.error).toHaveBeenCalledWith('Storage cleanup stopped: Error');
  });

  it.each(['listObjects', 'deleteMany'] as const)(
    'stops without throwing when %s fails',
    async (method) => {
      await fill();
      const before = keys();
      vi.spyOn(storage, method).mockImplementation(() => {
        throw new Error('down');
      });
      await expect(service.run()).resolves.toBeUndefined();
      expect(keys()).toEqual(before);
    },
  );

  it('does nothing when another cleanup holds the lock', async () => {
    await fill();
    references.withLock.mockResolvedValue(false);
    const before = keys();
    await service.run();
    expect(keys()).toEqual(before);
  });

  it('works in batches and leaves the surplus to the next run', async () => {
    const surplus = 3;
    for (let index = 0; index < MAX_ORPHANS_PER_RUN + surplus; index += 1) {
      await put(`portfolios/2/file-${index}`);
    }
    const remove = vi.spyOn(storage, 'deleteMany');
    await service.run();
    expect(keys()).toHaveLength(surplus);
    expect(Math.max(...remove.mock.calls.map(([batch]) => batch.length))).toBe(
      CLEANUP_BATCH_SIZE,
    );
    await service.run();
    expect(keys()).toEqual([]);
  });

  it('stops between batches and is awaited on shutdown', async () => {
    for (let index = 0; index < CLEANUP_BATCH_SIZE * 2; index += 1) {
      await put(`portfolios/2/file-${index}`);
    }
    const gate = Promise.withResolvers<void>();
    const reached = Promise.withResolvers<void>();
    vi.spyOn(storage, 'deleteMany').mockImplementation(async (batch) => {
      reached.resolve();
      await gate.promise;
      batch.forEach((key) => storage.objects.delete(key));
    });
    void service.run();
    await reached.promise;
    let closed = false;
    const closing = service.onModuleDestroy().then(() => (closed = true));
    await setImmediate();
    expect(closed).toBe(false);
    gate.resolve();
    await closing;
    expect(keys()).toHaveLength(CLEANUP_BATCH_SIZE);
  });

  it('runs after the start, then regularly, without overlap', async () => {
    vi.useFakeTimers();
    try {
      const gate = Promise.withResolvers<boolean>();
      references.withLock.mockReturnValue(gate.promise);
      service.onApplicationBootstrap();
      expect(references.withLock).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(FIRST_CLEANUP_DELAY_MS);
      expect(references.withLock).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(CLEANUP_INTERVAL_MS);
      expect(references.withLock).toHaveBeenCalledTimes(1);
      gate.resolve(true);
      await vi.advanceTimersByTimeAsync(CLEANUP_INTERVAL_MS);
      expect(references.withLock).toHaveBeenCalledTimes(2);
      await service.onModuleDestroy();
      await vi.advanceTimersByTimeAsync(CLEANUP_INTERVAL_MS);
      expect(references.withLock).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  async function expectNothingDeleted(runs = 2) {
    const before = keys();
    const remove = vi.spyOn(storage, 'deleteMany');
    for (let run = 0; run < runs; run += 1) {
      await service.run();
    }
    expect(remove).not.toHaveBeenCalled();
    expect(keys()).toEqual(before);
  }

  function logged(): string {
    return JSON.stringify(
      [logs.log, logs.warn, logs.error].map(({ mock }) => mock.calls),
    );
  }

  it.each([
    ['of another database', FOREIGN_IDENTITY],
    ['empty', ''],
    ['followed by a line break', `${IDENTITY}\n`],
    ['in another case', IDENTITY.toUpperCase()],
    ['too long', IDENTITY.repeat(1000)],
  ])('deletes nothing when the marker is %s', async (_case, content) => {
    await fill();
    await mark(content);
    await expectNothingDeleted();
    expect(marker()).toBe(content);
    expect(logs.warn).toHaveBeenCalledWith(
      'Storage cleanup aborted: the storage does not belong to this database',
    );
    expect(logged()).not.toMatch(/aaaa|bbbb|AAAA|portfolios/);
  });

  it.each([null, '', 'not-an-identity'])(
    'neither deletes nor claims when the database identity is %j',
    async (identity) => {
      await fill();
      references.findStorageIdentity.mockResolvedValue(identity);
      await expectNothingDeleted();
      expect(marker()).toBe(IDENTITY);
      unmark();
      await expectNothingDeleted();
      expect(marker()).toBeUndefined();
    },
  );

  it('claims an unmarked bucket first, and deletes on the next run', async () => {
    await fill();
    unmark();
    await expectNothingDeleted(1);
    expect(marker()).toBe(IDENTITY);
    expect(logs.log).toHaveBeenCalledExactlyOnceWith(
      'Storage claimed by this database, nothing deleted until the next run',
    );
    await service.run();
    const cleaned = keys();
    expect(cleaned).toEqual([...KEPT].sort());
    await service.run();
    expect(keys()).toEqual(cleaned);
  });

  it('does not claim a foreign bucket with the same portfolio ids', async () => {
    await put('portfolios/1/avatar-theirs.png');
    await put('portfolios/1/projects/zyxwvuts87654321/bundle-used/index.html');
    await put('portfolios/2/avatar-theirs.png');
    unmark();
    await expectNothingDeleted();
    expect(marker()).toBeUndefined();
    expect(logs.warn).toHaveBeenCalledWith(
      'Storage not claimed, nothing deleted: playable bundles of this database are missing from it',
    );
    expect(logged()).not.toMatch(/aaaa|portfolios/);
  });

  it.each([
    ['one of two bundles is missing', [`${PROJECT}/bundle-gone`]],
    ['a bundle has no index of its own', [`${PROJECT}/bundle-half`]],
  ])('does not claim when %s', async (_case, missing) => {
    await fill();
    await put(`${PROJECT}/bundle-half/js/index.html`);
    references.findBundleKeys.mockResolvedValue([
      `${PROJECT}/bundle-used`,
      ...missing,
    ]);
    unmark();
    await expectNothingDeleted();
    expect(marker()).toBeUndefined();
  });

  it.each([
    ['a filled bucket', fill],
    ['an empty bucket', () => Promise.resolve()],
  ])(
    'does not claim %s without a referenced bundle',
    async (_case, prepare) => {
      await prepare();
      references.findBundleKeys.mockResolvedValue([]);
      unmark();
      await expectNothingDeleted();
      expect(marker()).toBeUndefined();
      expect(logs.log).toHaveBeenCalledWith(
        'Storage not claimed, nothing deleted: this database references no playable bundle',
      );
    },
  );

  it('does not claim an empty bucket', async () => {
    unmark();
    await expectNothingDeleted();
    expect(marker()).toBeUndefined();
  });

  it('does not claim a bucket holding a portfolio never issued', async () => {
    await fill();
    await put('portfolios/3/unknown');
    unmark();
    await expectNothingDeleted();
    expect(marker()).toBeUndefined();
  });

  it('claims with a bundle that was uploaded recently', async () => {
    await put(`${PROJECT}/bundle-used/index.html`, RECENT);
    unmark();
    await service.run();
    expect(marker()).toBe(IDENTITY);
  });

  it('lets one of two databases claiming at once proceed', async () => {
    await fill();
    unmark();
    const other = new StorageCleanupService(
      {
        ...references,
        findStorageIdentity: () => Promise.resolve(FOREIGN_IDENTITY),
      },
      storage,
      () => NOW,
    );
    await Promise.all([service.run(), other.run()]);
    expect(keys()).toEqual([...KEPT, ...ORPHANS].sort());
    const winner = marker() === IDENTITY ? service : other;
    const loser = winner === service ? other : service;
    const remove = vi.spyOn(storage, 'deleteMany');
    await loser.run();
    expect(remove).not.toHaveBeenCalled();
    await winner.run();
    expect(remove).toHaveBeenCalledOnce();
  });

  it.each([
    [
      'opening it fails',
      () =>
        vi
          .spyOn(storage, 'openStream')
          .mockRejectedValue(new StorageUnavailableException()),
    ],
    [
      'reading it fails',
      () =>
        vi.spyOn(storage, 'openStream').mockResolvedValue(
          new Readable({
            read() {
              this.destroy(new StorageUnavailableException());
            },
          }),
        ),
    ],
  ])(
    'stops without claiming when %s on the marker',
    async (_case, breakRead) => {
      await fill();
      unmark();
      breakRead();
      await expectNothingDeleted(1);
      expect(marker()).toBeUndefined();
      expect(logs.error).toHaveBeenCalledExactlyOnceWith(
        'Storage cleanup stopped: StorageUnavailableException',
      );
    },
  );

  const unanswered = () => new Promise<never>(() => undefined);

  it.each([
    [
      'the listing',
      () =>
        vi.spyOn(storage, 'listObjects').mockReturnValue({
          [Symbol.asyncIterator]: () => ({ next: unanswered }),
        } as unknown as AsyncGenerator<never>),
    ],
    [
      'the opening of the marker',
      () => vi.spyOn(storage, 'openStream').mockImplementation(unanswered),
    ],
    [
      'the reading of the marker',
      () =>
        vi
          .spyOn(storage, 'openStream')
          .mockResolvedValue(new Readable({ read: () => undefined })),
    ],
    [
      'the claim',
      () => {
        unmark();
        return vi.spyOn(storage, 'upload').mockImplementation(unanswered);
      },
    ],
    [
      'a deletion',
      () => vi.spyOn(storage, 'deleteMany').mockImplementation(unanswered),
    ],
  ])(
    'gives up when the storage never answers %s, without blocking the shutdown',
    async (_case, silence) => {
      await fill();
      const silenced = silence();
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      void service.run();
      await vi.waitFor(() => expect(silenced).toHaveBeenCalled());
      let closed = false;
      const closing = service.onModuleDestroy().then(() => (closed = true));
      await setImmediate();
      expect(closed).toBe(false);
      await vi.advanceTimersByTimeAsync(STORAGE_TIMEOUT_MS);
      await closing;
      expect(keys()).toEqual([...KEPT, ...ORPHANS].sort());
    },
  );
});
