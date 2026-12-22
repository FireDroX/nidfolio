import { Logger } from '@nestjs/common';
import type { Client } from 'minio';
import { StorageUnavailableException } from '../../common/exceptions/storage/storage-unavailable.exception.js';
import { MinioStorageService } from './minio.storage.service.js';

describe('MinioStorageService', () => {
  const client = {
    fPutObject: vi.fn(),
    removeIncompleteUpload: vi.fn(),
    removeObjects: vi.fn(),
  };
  const service = new MinioStorageService(
    client as unknown as Client,
    'bucket',
  );

  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterAll(() => vi.restoreAllMocks());

  it('uploads a file from disk with its type', async () => {
    client.fPutObject.mockResolvedValue({});
    await service.uploadFile('a/b.css', '/tmp/0', 'text/css');
    expect(client.fPutObject).toHaveBeenCalledWith(
      'bucket',
      'a/b.css',
      '/tmp/0',
      { 'Content-Type': 'text/css' },
    );
    expect(client.removeIncompleteUpload).not.toHaveBeenCalled();
  });

  it('drops the incomplete upload of a failed file', async () => {
    client.fPutObject.mockRejectedValue(new Error('socket'));
    client.removeIncompleteUpload.mockRejectedValue(new Error('no upload'));
    await expect(
      service.uploadFile('a/b.css', '/tmp/0', 'text/css'),
    ).rejects.toThrow(StorageUnavailableException);
    expect(client.removeIncompleteUpload).toHaveBeenCalledWith(
      'bucket',
      'a/b.css',
    );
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
