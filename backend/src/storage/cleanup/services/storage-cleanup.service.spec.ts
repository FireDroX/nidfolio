import { Logger } from '@nestjs/common';
import type { MockInstance } from 'vitest';
import { MemoryStorage } from '../../../../test/support/memory-storage.js';
import type { StorageReferenceRepository } from '../persistence/storage-reference.repository.js';
import {
  CLEANUP_BATCH_SIZE,
  CLEANUP_INTERVAL_MS,
  FIRST_CLEANUP_DELAY_MS,
  GRACE_PERIOD_MS,
  MAX_ORPHANS_PER_RUN,
  StorageCleanupService,
} from './storage-cleanup.service.js';

const NOW = new Date('2026-06-01T12:00:00Z');
const OLD = new Date(NOW.getTime() - GRACE_PERIOD_MS);
const RECENT = new Date(OLD.getTime() + 1);
const PROJECT = 'portfolios/1/projects/abcdefgh12345678';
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
  } satisfies StorageReferenceRepository;
  let storage: MemoryStorage;
  let service: StorageCleanupService;
  let logs: Record<'log' | 'warn' | 'error', MockInstance>;

  async function put(key: string, lastModified: Date | undefined = OLD) {
    await storage.upload(key, Buffer.from('x'), 'text/plain');
    storage.objects.get(key)!.lastModified = lastModified;
  }

  function keys(): string[] {
    return [...storage.objects.keys()].sort();
  }

  async function fill() {
    for (const key of [...KEPT, ...ORPHANS]) {
      await put(key);
    }
  }

  beforeEach(() => {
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
  });

  afterEach(() => vi.restoreAllMocks());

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
    expect(storage.objects.size).toBe(surplus);
    expect(Math.max(...remove.mock.calls.map(([batch]) => batch.length))).toBe(
      CLEANUP_BATCH_SIZE,
    );
    await service.run();
    expect(storage.objects.size).toBe(0);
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
    await new Promise((resolve) => setImmediate(resolve));
    expect(closed).toBe(false);
    gate.resolve();
    await closing;
    expect(storage.objects.size).toBe(CLEANUP_BATCH_SIZE);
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
});
