import { setTimeout } from 'node:timers/promises';
import type { StorageService } from './services/storage.service.js';
import { withTimeLimit } from './with-time-limit.js';

const ATTEMPTS = 3;
const RETRY_DELAY_MS = 200;

export async function discardObjects(
  storage: StorageService,
  findKeys: () => string[] | Promise<string[]>,
  onFailure: () => void,
): Promise<void> {
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    try {
      await withTimeLimit(storage.deleteMany(await findKeys()));
      return;
    } catch {
      if (attempt < ATTEMPTS) {
        await setTimeout(RETRY_DELAY_MS);
      }
    }
  }
  onFailure();
}
