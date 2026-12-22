import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import type { Readable } from 'node:stream';
import { Client } from 'minio';
import { StorageObjectNotFoundException } from '../../common/exceptions/storage/storage-object-not-found.exception.js';
import { StorageUnavailableException } from '../../common/exceptions/storage/storage-unavailable.exception.js';
import { StorageService, StoredObjectStat } from './storage.service.js';

@Injectable()
export class MinioStorageService implements StorageService, OnModuleInit {
  private readonly logger = new Logger(MinioStorageService.name);

  constructor(
    @Inject('StorageClient') private readonly client: Client,
    @Inject('StorageBucket') private readonly bucket: string,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!(await this.client.bucketExists(this.bucket))) {
      await this.client.makeBucket(this.bucket);
      this.logger.log(`Bucket "${this.bucket}" created`);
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
    try {
      await this.client.fPutObject(this.bucket, key, filePath, {
        'Content-Type': contentType,
      });
    } catch (error) {
      await this.client
        .removeIncompleteUpload(this.bucket, key)
        .catch(() => undefined);
      throw this.toStorageException(error);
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
    for await (const item of this.client.listObjectsV2(
      this.bucket,
      prefix,
      true,
    )) {
      const { name } = item as { name?: string };
      if (name !== undefined) {
        keys.push(name);
      }
    }
    return keys;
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

  private toStorageException(error: unknown): Error {
    if (this.isNotFoundError(error)) {
      return new StorageObjectNotFoundException();
    }
    const { code, name } = error as { code?: string; name?: string };
    this.logger.error(`Storage request failed: ${code ?? name ?? 'unknown'}`);
    return new StorageUnavailableException();
  }

  private isNotFoundError(error: unknown): boolean {
    const code = (error as { code?: string } | null)?.code;
    return (
      error instanceof Error && (code === 'NotFound' || code === 'NoSuchKey')
    );
  }
}
