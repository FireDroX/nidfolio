import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { once } from 'node:events';
import { createReadStream, type ReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { Readable } from 'node:stream';
import { Client } from 'minio';
import { StorageCheckFailedException } from '../../common/exceptions/storage/storage-check-failed.exception.js';
import { StorageObjectNotFoundException } from '../../common/exceptions/storage/storage-object-not-found.exception.js';
import { StorageUnavailableException } from '../../common/exceptions/storage/storage-unavailable.exception.js';
import {
  StorageService,
  StoredObjectEntry,
  StoredObjectStat,
} from './storage.service.js';

@Injectable()
export class MinioStorageService implements StorageService, OnModuleInit {
  private readonly logger = new Logger(MinioStorageService.name);

  constructor(
    @Inject('StorageClient') private readonly client: Client,
    @Inject('StorageBucket') private readonly bucket: string,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      if (!(await this.client.bucketExists(this.bucket))) {
        await this.client.makeBucket(this.bucket);
        this.logger.log(`Bucket "${this.bucket}" created`);
      }
    } catch (error) {
      throw new StorageCheckFailedException(error);
    }
  }

  async upload(key: string, file: Buffer, contentType: string): Promise<void> {
    await this.client.putObject(this.bucket, key, file, file.length, {
      'Content-Type': contentType,
    });
  }

  async uploadFile(
    key: string,
    filePath: string,
    contentType: string,
  ): Promise<void> {
    let stream: ReadStream | undefined;
    try {
      const { size } = await stat(filePath);
      stream = createReadStream(filePath);
      const readFailure = this.readFailure(stream);
      await Promise.race([once(stream, 'open'), readFailure]);
      await Promise.race([
        this.client.putObject(this.bucket, key, stream, size, {
          'Content-Type': contentType,
        }),
        readFailure,
      ]);
    } catch (error) {
      await this.removeIncompleteUpload(key);
      throw this.toStorageException(error);
    } finally {
      stream?.destroy();
    }
  }

  async stat(key: string): Promise<StoredObjectStat> {
    try {
      const { size, etag, lastModified } = await this.client.statObject(
        this.bucket,
        key,
      );
      return { size, etag, lastModified };
    } catch (error) {
      throw this.toStorageException(error);
    }
  }

  async openStream(key: string): Promise<Readable> {
    try {
      return await this.client.getObject(this.bucket, key);
    } catch (error) {
      throw this.toStorageException(error);
    }
  }

  async listKeys(prefix: string): Promise<string[]> {
    const keys: string[] = [];
    for await (const { key } of this.listObjects(prefix)) {
      keys.push(key);
    }
    return keys;
  }

  async *listObjects(prefix: string): AsyncGenerator<StoredObjectEntry> {
    for await (const item of this.client.listObjectsV2(
      this.bucket,
      prefix,
      true,
    )) {
      const { name, lastModified } = item as {
        name?: string;
        lastModified?: Date;
      };
      if (name !== undefined) {
        yield { key: name, lastModified };
      }
    }
  }

  async deleteMany(keys: string[]): Promise<void> {
    if (keys.length === 0) {
      return;
    }
    let failures: unknown[];
    try {
      failures = await this.client.removeObjects(this.bucket, keys);
    } catch (error) {
      throw this.toStorageException(error);
    }
    if (failures.length > 0) {
      this.logger.error(
        `Storage request failed: ${failures.length} objects not deleted`,
      );
      throw new StorageUnavailableException();
    }
  }

  private readFailure(stream: ReadStream): Promise<never> {
    return new Promise((_, reject) => {
      stream.on('error', (error) => {
        if (!stream.readableEnded) {
          reject(error);
        }
      });
    });
  }

  private async removeIncompleteUpload(key: string): Promise<void> {
    try {
      await this.client.removeIncompleteUpload(this.bucket, key);
    } catch (error) {
      const reason = this.reason(error);
      if (reason !== 'NoSuchUpload') {
        this.logger.error(`Incomplete upload not removed: ${reason}`);
      }
    }
  }

  private toStorageException(error: unknown): Error {
    if (this.isNotFoundError(error)) {
      return new StorageObjectNotFoundException();
    }
    this.logger.error(`Storage request failed: ${this.reason(error)}`);
    return new StorageUnavailableException();
  }

  private reason(error: unknown): string {
    const { code, name } = error as { code?: string; name?: string };
    return code ?? name ?? 'unknown';
  }

  private isNotFoundError(error: unknown): boolean {
    const code = (error as { code?: string } | null)?.code;
    return (
      error instanceof Error && (code === 'NotFound' || code === 'NoSuchKey')
    );
  }
}
