import { Logger } from '@nestjs/common';
import { MemoryStorage } from '../../../test/support/memory-storage.js';
import { ConfirmationMismatchException } from '../../common/exceptions/account/confirmation-mismatch.exception.js';
import { StorageUnavailableException } from '../../common/exceptions/storage/storage-unavailable.exception.js';
import type { ErrorTrackerService } from '../../monitoring/services/error-tracker.service.js';
import { STORAGE_TIMEOUT_MS } from '../../storage/with-time-limit.js';
import { AccountDeletionService } from './account-deletion.service.js';

describe('AccountDeletionService', () => {
  const deleteConfirmed = vi.fn();
  const captureUnexpected = vi.fn();
  let storage: MemoryStorage;
  let service: AccountDeletionService;

  beforeEach(async () => {
    deleteConfirmed.mockReset().mockResolvedValue(1);
    captureUnexpected.mockReset();
    storage = new MemoryStorage();
    service = new AccountDeletionService({ deleteConfirmed }, storage, {
      captureUnexpected,
    } as unknown as ErrorTrackerService);
    for (const key of [
      'portfolios/1/avatar.png',
      'portfolios/1/projects/a/bundle-b/index.html',
      'portfolios/10/avatar.png',
      'portfolios/12/avatar.png',
    ]) {
      await storage.upload(key, Buffer.from(key), 'image/png');
    }
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('deletes the rows, then the files of that portfolio only', async () => {
    const list = vi.spyOn(storage, 'listKeys');
    await service.delete(7, 'ada');
    expect(deleteConfirmed).toHaveBeenCalledWith(7, 'ada');
    expect(deleteConfirmed.mock.invocationCallOrder[0]).toBeLessThan(
      list.mock.invocationCallOrder[0],
    );
    expect([...storage.objects.keys()]).toEqual([
      'portfolios/10/avatar.png',
      'portfolios/12/avatar.png',
    ]);
  });

  it('leaves the storage alone without a portfolio', async () => {
    deleteConfirmed.mockResolvedValue(null);
    const list = vi.spyOn(storage, 'listKeys');
    await service.delete(7, 'ada@example.org');
    expect(list).not.toHaveBeenCalled();
  });

  it('deletes no file when the account is not deleted', async () => {
    deleteConfirmed.mockRejectedValue(new ConfirmationMismatchException());
    const list = vi.spyOn(storage, 'listKeys');
    await expect(service.delete(7, 'wrong')).rejects.toBeInstanceOf(
      ConfirmationMismatchException,
    );
    expect(list).not.toHaveBeenCalled();
    expect(storage.objects.size).toBe(4);
  });

  it.each([
    [
      'listKeys' as const,
      Object.assign(new Error('portfolios/1/ for ada'), {
        code: 'ECONNREFUSED',
      }),
      'ECONNREFUSED',
    ],
    [
      'deleteMany' as const,
      new StorageUnavailableException(),
      'StorageUnavailableException',
    ],
  ])(
    'succeeds when %s fails, logs the reason only and alerts',
    async (method, failure, reason) => {
      const log = vi.spyOn(Logger.prototype, 'error').mockReturnValue();
      vi.spyOn(storage, method).mockRejectedValue(failure);
      await expect(service.delete(7, 'ada')).resolves.toBeUndefined();
      expect(log.mock.calls).toEqual([
        [`Files of a deleted account not removed: ${reason}`],
      ]);
      expect(captureUnexpected).toHaveBeenCalledExactlyOnceWith(
        failure,
        'DELETE /api/account',
      );
    },
  );

  it.each(['listKeys' as const, 'deleteMany' as const])(
    'succeeds when %s never answers and logs it',
    async (method) => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const log = vi.spyOn(Logger.prototype, 'error').mockReturnValue();
      vi.spyOn(storage, method).mockReturnValue(new Promise<never>(() => {}));
      const deleted = vi.fn();
      const running = service.delete(7, 'ada').then(deleted);
      await vi.advanceTimersByTimeAsync(STORAGE_TIMEOUT_MS - 1);
      expect(deleted).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      await running;
      expect(log.mock.calls).toEqual([
        ['Files of a deleted account not removed: StorageUnavailableException'],
      ]);
    },
  );
});
