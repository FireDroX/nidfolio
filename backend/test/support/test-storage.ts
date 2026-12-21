import { MinioStorageService } from '../../src/storage/services/minio.storage.service.js';
import type { StorageService } from '../../src/storage/services/storage.service.js';
import {
  createStorageClient,
  readStorageSettings,
} from '../../src/storage/storage.client.js';

export async function openTestStorage(): Promise<StorageService> {
  const settings = readStorageSettings((key) => process.env[key]);
  const storage = new MinioStorageService(
    createStorageClient(settings),
    settings.bucket,
  );
  await storage.onModuleInit();
  return storage;
}
