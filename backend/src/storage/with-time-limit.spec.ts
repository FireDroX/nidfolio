import { setImmediate } from 'node:timers/promises';
import { StorageUnavailableException } from '../common/exceptions/storage/storage-unavailable.exception.js';
import { STORAGE_TIMEOUT_MS, withTimeLimit } from './with-time-limit.js';

describe('withTimeLimit', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  afterEach(() => vi.useRealTimers());

  it('gives the result of an operation and leaves no timer', async () => {
    await expect(withTimeLimit(Promise.resolve('done'))).resolves.toBe('done');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('gives the error of an operation', async () => {
    const failure = new Error('socket');
    await expect(withTimeLimit(Promise.reject(failure))).rejects.toBe(failure);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('fails once the limit passes and discards a late result', async () => {
    const operation = Promise.withResolvers<string>();
    const discard = vi.fn();
    const failed = expect(
      withTimeLimit(operation.promise, undefined, discard),
    ).rejects.toBeInstanceOf(StorageUnavailableException);
    await vi.advanceTimersByTimeAsync(STORAGE_TIMEOUT_MS);
    await failed;
    operation.resolve('late');
    await setImmediate();
    expect(discard).toHaveBeenCalledWith('late');
  });

  it('ignores an operation that fails after the limit', async () => {
    const operation = Promise.withResolvers<string>();
    const discard = vi.fn();
    const failed = expect(
      withTimeLimit(operation.promise, undefined, discard),
    ).rejects.toBeInstanceOf(StorageUnavailableException);
    await vi.advanceTimersByTimeAsync(STORAGE_TIMEOUT_MS);
    await failed;
    operation.reject(new Error('socket'));
    await setImmediate();
    expect(discard).not.toHaveBeenCalled();
  });

  it.each([
    ['during the wait', false],
    ['before the wait', true],
  ])('stops on a signal aborted %s', async (_case, early) => {
    const controller = new AbortController();
    const reason = new Error('left');
    if (early) {
      controller.abort(reason);
    }
    const failed = expect(
      withTimeLimit(new Promise(() => undefined), controller.signal),
    ).rejects.toBe(reason);
    controller.abort(reason);
    await failed;
    expect(vi.getTimerCount()).toBe(0);
  });
});
