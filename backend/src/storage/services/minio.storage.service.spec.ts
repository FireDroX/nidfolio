import { Logger } from '@nestjs/common';
import { once } from 'node:events';
import type { ReadStream } from 'node:fs';
import { mkdtemp, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from 'minio';
import { StorageUnavailableException } from '../../common/exceptions/storage/storage-unavailable.exception.js';
import { MinioStorageService } from './minio.storage.service.js';

describe('MinioStorageService', () => {
  const client = {
    putObject: vi.fn(),
    removeIncompleteUpload: vi.fn(),
    removeObjects: vi.fn(),
  };
  const service = new MinioStorageService(
    client as unknown as Client,
    'bucket',
  );

  let directory: string;
  let file: string;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'minio-spec-'));
    file = join(directory, '0');
    await writeFile(file, 'body {}');
  });

  afterAll(() => rm(directory, { recursive: true, force: true }));

  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterAll(() => vi.restoreAllMocks());

  it('uploads a file from disk with its size and type', async () => {
    client.putObject.mockResolvedValue({});
    await service.uploadFile('a/b.css', file, 'text/css');
    expect(client.putObject).toHaveBeenCalledWith(
      'bucket',
      'a/b.css',
      expect.anything(),
      7,
      { 'Content-Type': 'text/css' },
    );
    const stream = client.putObject.mock.calls[0][2] as ReadStream;
    expect(stream.destroyed).toBe(true);
    expect(client.removeIncompleteUpload).not.toHaveBeenCalled();
  });

  it('drops the incomplete upload of a failed file', async () => {
    client.putObject.mockRejectedValue(new Error('socket'));
    client.removeIncompleteUpload.mockResolvedValue(undefined);
    await expect(
      service.uploadFile('a/b.css', file, 'text/css'),
    ).rejects.toThrow(StorageUnavailableException);
    expect(client.removeIncompleteUpload).toHaveBeenCalledWith(
      'bucket',
      'a/b.css',
    );
  });

  it('logs an incomplete upload that cannot be dropped', async () => {
    const log = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    client.putObject.mockRejectedValue(new Error('socket'));
    client.removeIncompleteUpload.mockRejectedValue(
      Object.assign(new Error('secret'), { code: 'AccessDenied' }),
    );
    await expect(
      service.uploadFile('a/b.css', file, 'text/css'),
    ).rejects.toThrow(StorageUnavailableException);
    expect(log).toHaveBeenCalledWith(
      'Incomplete upload not removed: AccessDenied',
    );
  });

  it('closes a large file when its multipart upload fails', async () => {
    const partSize = 5 * 1024 * 1024;
    const real = new Client({
      endPoint: 'localhost',
      port: 1,
      useSSL: false,
      accessKey: 'key',
      secretKey: 'secret-key',
      partSize,
    });
    const internals = real as unknown as Record<string, () => unknown>;
    vi.spyOn(internals, 'findUploadId').mockResolvedValue(undefined);
    const initiate = vi
      .spyOn(internals, 'initiateNewMultipartUpload')
      .mockResolvedValue('upload');
    vi.spyOn(internals, 'makeRequestAsyncOmit').mockRejectedValue(
      new Error('socket'),
    );
    const put = vi.spyOn(real, 'putObject');
    const large = join(directory, 'large');
    await writeFile(large, '');
    await truncate(large, 4 * partSize);

    await expect(
      new MinioStorageService(real, 'bucket').uploadFile(
        'a/large.bin',
        large,
        'application/octet-stream',
      ),
    ).rejects.toThrow(StorageUnavailableException);

    expect(initiate).toHaveBeenCalled();
    const stream = put.mock.calls[0][2] as ReadStream;
    if (!stream.closed) {
      await Promise.race([
        once(stream, 'close'),
        new Promise((resolve) => setTimeout(resolve, 1000)),
      ]);
    }
    expect(stream.closed).toBe(true);
  });

  it('deletes the keys', async () => {
    client.removeObjects.mockResolvedValue([]);
    await service.deleteMany(['a', 'b']);
    expect(client.removeObjects).toHaveBeenCalledWith('bucket', ['a', 'b']);
  });

  it('does not call the storage without keys', async () => {
    await service.deleteMany([]);
    expect(client.removeObjects).not.toHaveBeenCalled();
  });

  it('fails when a key is not deleted', async () => {
    client.removeObjects.mockResolvedValue([
      { Key: 'a', Code: 'AccessDenied' },
    ]);
    await expect(service.deleteMany(['a'])).rejects.toThrow(
      StorageUnavailableException,
    );
  });

  it('hides the error of a failed deletion', async () => {
    client.removeObjects.mockRejectedValue(new Error('socket'));
    await expect(service.deleteMany(['a'])).rejects.toThrow(
      StorageUnavailableException,
    );
  });
});
