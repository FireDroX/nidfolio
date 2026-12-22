import { StorageUnavailableException } from '../common/exceptions/storage/storage-unavailable.exception.js';

export const STORAGE_TIMEOUT_MS = 60_000;

export async function withTimeLimit<T>(
  operation: Promise<T>,
  signal?: AbortSignal,
  discard?: (late: T) => void,
): Promise<T> {
  const limit = Promise.withResolvers<never>();
  const leave = () => limit.reject(signal?.reason);
  const timer = setTimeout(
    () => limit.reject(new StorageUnavailableException()),
    STORAGE_TIMEOUT_MS,
  );
  signal?.addEventListener('abort', leave);
  if (signal?.aborted) {
    leave();
  }
  try {
    return await Promise.race([operation, limit.promise]);
  } catch (error) {
    operation.then(discard, () => undefined);
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', leave);
  }
}
