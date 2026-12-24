import { Logger } from '@nestjs/common';
import * as fs from 'node:fs';
import { mkdtemp, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { setImmediate } from 'node:timers/promises';
import { Client } from 'minio';
import { StorageCheckFailedException } from '../../common/exceptions/storage/storage-check-failed.exception.js';
import { StorageUnavailableException } from '../../common/exceptions/storage/storage-unavailable.exception.js';
import { MinioStorageService } from './minio.storage.service.js';

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof fs>();
  return { ...actual, createReadStream: vi.fn(actual.createReadStream) };
});

const disk = await vi.importActual<typeof fs>('node:fs');

const PART_SIZE = 5 * 1024 * 1024;

function diskError(code: string): NodeJS.ErrnoException {
  return Object.assign(new Error(code), { code });
}

function breakNextStream(faults: object): void {
  vi.mocked(fs.createReadStream).mockImplementationOnce((path) =>
    disk.createReadStream(path, {
      fs: { open: disk.open, read: disk.read, close: disk.close, ...faults },
    }),
  );
}

const failingOpen = {
  open: (...args: unknown[]) => {
    const done = args.at(-1) as (error: Error) => void;
    process.nextTick(done, diskError('EACCES'));
  },
};

function failingReadAfter(bytes: number): object {
  const read = disk.read as (...args: unknown[]) => void;
  let total = 0;
  return {
    read: (...args: unknown[]) => {
      const done = args.pop() as (...result: unknown[]) => void;
      if (total >= bytes) {
        process.nextTick(done, diskError('EIO'));
        return;
      }
      read(...args, (error: unknown, count: number, buffer: Buffer) => {
        total += count;
        done(error, count, buffer);
      });
    },
  };
}

const failingClose = {
  close: (fd: number, done: (error: Error) => void) => {
    disk.close(fd, () => done(diskError('EIO')));
  },
};

function offlineClient(partSize?: number) {
  const client = new Client({
    endPoint: 'localhost',
    port: 1,
    useSSL: false,
    accessKey: 'key',
    secretKey: 'secret-key',
    partSize,
  });
  const internals = client as unknown as Record<string, () => unknown>;
  vi.spyOn(internals, 'findUploadId').mockResolvedValue(undefined);
  return {
    service: new MinioStorageService(client, 'bucket'),
    put: vi.spyOn(client, 'putObject'),
    initiate: vi
      .spyOn(internals, 'initiateNewMultipartUpload')
      .mockResolvedValue('upload'),
    send: vi
      .spyOn(internals, 'makeRequestAsyncOmit')
      .mockResolvedValue({ headers: {} }),
    single: vi.spyOn(internals, 'makeRequestStreamAsync'),
    complete: vi.spyOn(internals, 'completeMultipartUpload'),
  };
}

function openedStream(): fs.ReadStream {
  return vi.mocked(fs.createReadStream).mock.results[0].value as fs.ReadStream;
}

async function closed(stream: fs.ReadStream): Promise<void> {
  if (!stream.closed) {
    await new Promise((resolve) => stream.once('close', resolve));
  }
}

describe('MinioStorageService', () => {
  const client = {
    bucketExists: vi.fn(),
    putObject: vi.fn(),
    removeIncompleteUpload: vi.fn(),
    removeObjects: vi.fn(),
    listObjectsV2: vi.fn(),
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

  async function sparseFile(name: string, size: number): Promise<string> {
    const path = join(directory, name);
    await writeFile(path, '');
    await truncate(path, size);
    return path;
  }

  function upload(target: MinioStorageService, path: string): Promise<void> {
    return target.uploadFile('a/large.bin', path, 'application/octet-stream');
  }

  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterAll(() => vi.restoreAllMocks());

  it('reports a failed bucket check at start with its code only', async () => {
    client.bucketExists.mockRejectedValue(
      Object.assign(new Error('secret-from-a-vault'), { code: 'AccessDenied' }),
    );
    await expect(service.onModuleInit()).rejects.toThrow(
      new StorageCheckFailedException({ code: 'AccessDenied' }),
    );
  });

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
    const stream = client.putObject.mock.calls[0][2] as fs.ReadStream;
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

  it('does not log that there was no multipart upload to drop', async () => {
    const log = vi.spyOn(Logger.prototype, 'error');
    client.putObject.mockRejectedValue(new Error('socket'));
    client.removeIncompleteUpload.mockRejectedValue(
      Object.assign(new Error('gone'), { code: 'NoSuchUpload' }),
    );
    await expect(
      service.uploadFile('a/b.css', file, 'text/css'),
    ).rejects.toThrow(StorageUnavailableException);
    expect(client.removeIncompleteUpload).toHaveBeenCalled();
    expect(log.mock.calls).toEqual([['Storage request failed: Error']]);
  });

  it('closes a large file when its multipart upload fails', async () => {
    const { service: offline, initiate, send } = offlineClient(PART_SIZE);
    send.mockRejectedValue(new Error('socket'));
    const large = await sparseFile('large', 4 * PART_SIZE);

    await expect(upload(offline, large)).rejects.toThrow(
      StorageUnavailableException,
    );

    expect(initiate).toHaveBeenCalled();
    await closed(openedStream());
    expect(openedStream().destroyed).toBe(true);
  });

  it.each([
    ['a file over 64 MiB', 65 * 1024 * 1024],
    ['an empty file', 0],
  ])('rejects when %s cannot be opened', async (_, size) => {
    const { service: offline, put, send, single } = offlineClient();
    single.mockRejectedValue(new Error('socket'));
    const path = await sparseFile('unopenable', size);
    breakNextStream(failingOpen);

    await expect(upload(offline, path)).rejects.toThrow(
      StorageUnavailableException,
    );

    expect(openedStream().destroyed).toBe(true);
    expect(put).not.toHaveBeenCalled();
    expect(single).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'DELETE' }),
      '',
      [204],
    );
  });

  it('rejects when reading fails during a multipart upload', async () => {
    const { service: offline, send, complete } = offlineClient(PART_SIZE);
    const path = await sparseFile('unreadable', 4 * PART_SIZE);
    breakNextStream(failingReadAfter(PART_SIZE + 1024 * 1024));

    await expect(upload(offline, path)).rejects.toThrow(
      StorageUnavailableException,
    );

    await closed(openedStream());
    await setImmediate();
    expect(openedStream().destroyed).toBe(true);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'PUT' }),
      expect.anything(),
    );
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'DELETE' }),
      '',
      [204],
    );
    expect(complete).not.toHaveBeenCalled();
  });

  it('ignores a part that fails after the read error', async () => {
    const { service: offline, send, complete } = offlineClient(PART_SIZE);
    const part = Promise.withResolvers<unknown>();
    send.mockReturnValueOnce(part.promise);
    const path = await sparseFile('unreadable', 4 * PART_SIZE);
    breakNextStream(failingReadAfter(PART_SIZE + 1024 * 1024));

    await expect(upload(offline, path)).rejects.toThrow(
      StorageUnavailableException,
    );
    part.reject(new Error('NoSuchUpload'));
    await setImmediate();

    expect(complete).not.toHaveBeenCalled();
  });

  it('waits for the storage when only closing the file fails', async () => {
    const stored = Promise.withResolvers<object>();
    client.putObject.mockImplementation(
      (_bucket, _key, stream: fs.ReadStream) => {
        stream.once('close', () => stored.resolve({}));
        stream.resume();
        return stored.promise;
      },
    );
    breakNextStream(failingClose);

    await service.uploadFile('a/b.css', file, 'text/css');

    expect(openedStream().errored).toMatchObject({ code: 'EIO' });
    expect(client.removeIncompleteUpload).not.toHaveBeenCalled();
  });

  it('survives a file that fails to close after a failed upload', async () => {
    client.putObject.mockRejectedValue(new Error('socket'));
    breakNextStream(failingClose);

    await expect(
      service.uploadFile('a/b.css', file, 'text/css'),
    ).rejects.toThrow(StorageUnavailableException);

    await closed(openedStream());
    expect(openedStream().errored).toMatchObject({ code: 'EIO' });
  });

  it('streams the objects of a prefix with their dates', async () => {
    const lastModified = new Date();
    client.listObjectsV2.mockReturnValue(
      Readable.from([{ name: 'a/1', lastModified }, { prefix: 'a/b/' }]),
    );
    const listed = [];
    for await (const object of service.listObjects('a/')) {
      listed.push(object);
    }
    expect(listed).toEqual([{ key: 'a/1', lastModified }]);
    expect(client.listObjectsV2).toHaveBeenCalledWith('bucket', 'a/', true);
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
