import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { StorageObjectNotFoundException } from '../../src/common/exceptions/storage/storage-object-not-found.exception.js';
import type {
  StorageService,
  StoredObjectEntry,
  StoredObjectStat,
} from '../../src/storage/services/storage.service.js';

export interface MemoryObject {
  content: Buffer;
  contentType: string;
  lastModified?: Date;
}

export class MemoryStorage implements StorageService {
  readonly objects = new Map<string, MemoryObject>();
  readonly sources: string[] = [];

  upload(key: string, file: Buffer, contentType: string): Promise<void> {
    this.objects.set(key, {
      content: file,
      contentType,
      lastModified: new Date(),
    });
    return Promise.resolve();
  }

  async uploadFile(
    key: string,
    filePath: string,
    contentType: string,
  ): Promise<void> {
    this.sources.push(filePath);
    await this.upload(key, await readFile(filePath), contentType);
  }

  stat(key: string): Promise<StoredObjectStat> {
    const object = this.objects.get(key);
    return object
      ? Promise.resolve({
          size: object.content.length,
          etag: key,
          lastModified: new Date(),
        })
      : Promise.reject(new StorageObjectNotFoundException());
  }

  openStream(key: string): Promise<Readable> {
    const object = this.objects.get(key);
    return object
      ? Promise.resolve(Readable.from([object.content]))
      : Promise.reject(new StorageObjectNotFoundException());
  }

  listKeys(prefix: string): Promise<string[]> {
    return Promise.resolve(
      [...this.objects.keys()].filter((key) => key.startsWith(prefix)),
    );
  }

  async *listObjects(prefix: string): AsyncGenerator<StoredObjectEntry> {
    for (const key of await this.listKeys(prefix)) {
      yield { key, lastModified: this.objects.get(key)?.lastModified };
    }
  }

  deleteMany(keys: string[]): Promise<void> {
    keys.forEach((key) => this.objects.delete(key));
    return Promise.resolve();
  }
}
