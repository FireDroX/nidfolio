import { Logger } from '@nestjs/common';
import type { ErrorTrackerService } from '../../monitoring/services/error-tracker.service.js';
import type { ReportRepository } from '../persistence/report.repository.js';
import {
  FIRST_PURGE_DELAY_MS,
  PURGE_INTERVAL_MS,
  ReportPurgeService,
} from './report-purge.service.js';

describe('ReportPurgeService', () => {
  const deleteResolvedBefore = vi.fn();
  const log = vi.fn();
  const logError = vi.fn();
  const captureUnexpected = vi.fn();
  let now: Date;
  let service: ReportPurgeService;

  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(Logger.prototype, 'log').mockImplementation(log);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(logError);
    deleteResolvedBefore.mockResolvedValue(0);
    now = new Date('2026-12-31T12:00:00Z');
    service = new ReportPurgeService(
      { deleteResolvedBefore } as unknown as ReportRepository,
      () => now,
      { captureUnexpected } as unknown as ErrorTrackerService,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('deletes what was resolved more than 30 days ago', async () => {
    deleteResolvedBefore.mockResolvedValue(3);
    await service.run();
    expect(deleteResolvedBefore).toHaveBeenCalledWith(
      new Date('2026-12-01T12:00:00Z'),
    );
    expect(log).toHaveBeenCalledWith('Report purge: 3 reports deleted');
  });

  it('can be run again', async () => {
    await service.run();
    now = new Date('2027-01-01T12:00:00Z');
    await service.run();
    expect(deleteResolvedBefore.mock.calls).toEqual([
      [new Date('2026-12-01T12:00:00Z')],
      [new Date('2026-12-02T12:00:00Z')],
    ]);
  });

  it('runs one purge at a time', async () => {
    const gate = Promise.withResolvers<number>();
    deleteResolvedBefore.mockReturnValue(gate.promise);
    const first = service.run();
    const second = service.run();
    expect(second).toBe(first);
    gate.resolve(0);
    await first;
    expect(deleteResolvedBefore).toHaveBeenCalledTimes(1);
  });

  it('logs a failure without data and retries at the next run', async () => {
    deleteResolvedBefore.mockRejectedValueOnce(
      Object.assign(new Error('secret row content'), { code: 'ER_LOCK' }),
    );
    await expect(service.run()).resolves.toBeUndefined();
    expect(logError).toHaveBeenCalledWith('Report purge failed: ER_LOCK');
    expect(captureUnexpected).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ code: 'ER_LOCK' }),
      'job report-purge',
    );
    await service.run();
    expect(deleteResolvedBefore).toHaveBeenCalledTimes(2);
  });

  it('runs after a delay, then every day, until the module stops', async () => {
    vi.useFakeTimers();
    service.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(FIRST_PURGE_DELAY_MS - 1);
    expect(deleteResolvedBefore).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(deleteResolvedBefore).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(PURGE_INTERVAL_MS);
    expect(deleteResolvedBefore).toHaveBeenCalledTimes(2);
    await service.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(PURGE_INTERVAL_MS);
    expect(deleteResolvedBefore).toHaveBeenCalledTimes(2);
  });
});
