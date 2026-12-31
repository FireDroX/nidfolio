import { Logger } from '@nestjs/common';
import type { ErrorTrackerService } from '../../monitoring/services/error-tracker.service.js';
import type { CvImportVersionRepository } from '../persistence/cv-import-version.repository.js';
import type { CvImportRepository } from '../persistence/cv-import.repository.js';
import {
  CvImportPurgeService,
  FIRST_PURGE_DELAY_MS,
  PURGE_INTERVAL_MS,
} from './cv-import-purge.service.js';

describe('CvImportPurgeService', () => {
  const deleteStale = vi.fn();
  const deleteExpired = vi.fn();
  const log = vi.fn();
  const logError = vi.fn();
  const captureUnexpected = vi.fn();
  let now: Date;
  let service: CvImportPurgeService;

  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(Logger.prototype, 'log').mockImplementation(log);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(logError);
    deleteStale.mockResolvedValue(0);
    deleteExpired.mockResolvedValue(0);
    now = new Date('2026-12-31T12:00:00Z');
    service = new CvImportPurgeService(
      { deleteStale } as unknown as CvImportRepository,
      { deleteExpired } as unknown as CvImportVersionRepository,
      () => now,
      { captureUnexpected } as unknown as ErrorTrackerService,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('deletes what was called an hour ago or more and has no live proposal, and the expired versions', async () => {
    deleteStale.mockResolvedValue(3);
    deleteExpired.mockResolvedValue(2);
    await service.run();
    expect(deleteExpired).toHaveBeenCalledWith(now);
    expect(deleteStale).toHaveBeenCalledWith(
      new Date('2026-12-31T11:00:00Z'),
      now,
    );
    expect(log).toHaveBeenCalledWith(
      'CV proposal purge: 3 imports deleted, 2 previous versions deleted',
    );
  });

  it('runs one purge at a time', async () => {
    const gate = Promise.withResolvers<number>();
    deleteStale.mockReturnValue(gate.promise);
    const first = service.run();
    const second = service.run();
    expect(second).toBe(first);
    gate.resolve(0);
    await first;
    expect(deleteStale).toHaveBeenCalledTimes(1);
  });

  it('logs and tracks a failure without data, and retries at the next run', async () => {
    deleteStale.mockRejectedValueOnce(
      Object.assign(new Error('secret row content'), { code: 'ER_LOCK' }),
    );
    await expect(service.run()).resolves.toBeUndefined();
    expect(logError).toHaveBeenCalledWith('CV proposal purge failed: ER_LOCK');
    expect(captureUnexpected).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ code: 'ER_LOCK' }),
      'job cv-import-purge',
    );
    await service.run();
    expect(deleteStale).toHaveBeenCalledTimes(2);
  });

  it('runs after a delay, then every hour, until the module stops', async () => {
    vi.useFakeTimers();
    service.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(FIRST_PURGE_DELAY_MS - 1);
    expect(deleteStale).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(deleteStale).toHaveBeenCalledTimes(1);
    expect(PURGE_INTERVAL_MS).toBe(3_600_000);
    await vi.advanceTimersByTimeAsync(PURGE_INTERVAL_MS);
    expect(deleteStale).toHaveBeenCalledTimes(2);
    await service.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(PURGE_INTERVAL_MS);
    expect(deleteStale).toHaveBeenCalledTimes(2);
  });
});
