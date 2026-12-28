import { Logger } from '@nestjs/common';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { picture } from '../../../test/support/images.js';
import { MemoryStorage } from '../../../test/support/memory-storage.js';
import { fakeUpload, fileForm } from '../../../test/support/multipart.js';
import { InvalidImageException } from '../../common/exceptions/images/invalid-image.exception.js';
import { AvatarNotFoundException } from '../../common/exceptions/portfolios/avatar-not-found.exception.js';
import { PortfolioNotFoundException } from '../../common/exceptions/portfolios/portfolio-not-found.exception.js';
import { UploadInProgressException } from '../../common/exceptions/projects/upload-in-progress.exception.js';
import { StorageUnavailableException } from '../../common/exceptions/storage/storage-unavailable.exception.js';
import { ImageEncoderService } from '../../images/services/image-encoder.service.js';
import { StoredImagesService } from '../../images/services/stored-images.service.js';
import type { Mock } from 'vitest';
import type { TemplatesService } from '../../templates/services/templates.service.js';
import { STORAGE_TIMEOUT_MS } from '../../storage/with-time-limit.js';
import type { Portfolio } from '../entities/portfolio.entity.js';
import type {
  PortfolioChanges,
  PortfolioRepository,
} from '../persistence/portfolio.repository.js';
import { AvatarsService } from './avatars.service.js';
import { PortfoliosService } from './portfolios.service.js';

const OLD_KEY = 'portfolios/3/avatar-old.webp';
const NEW_KEY = /^portfolios\/3\/avatar-[0-9a-f]{32}\.webp$/;

type Change = (portfolio: Portfolio) => PortfolioChanges;

describe('AvatarsService', () => {
  const images = new ImageEncoderService();
  let row: Portfolio | null;
  let storage: MemoryStorage;
  let uploads: Mock<MemoryStorage['upload']>;
  let deletions: Mock<MemoryStorage['deleteMany']>;
  let events: string[];
  let service: AvatarsService;
  let upload: Buffer;
  let logged: string[];

  const updateByUserId = vi.fn();
  const repository = {
    findByUserId: () => Promise.resolve(row && { ...row }),
    updateByUserId,
  } as unknown as PortfolioRepository;

  function apply(_userId: number, change: Change) {
    if (row === null) {
      return Promise.resolve(null);
    }
    const changes = change({ ...row });
    Object.assign(row, changes);
    if ('avatarKey' in changes) {
      events.push(`row ${changes.avatarKey}`);
    }
    return Promise.resolve({ ...row });
  }

  beforeAll(async () => {
    upload = fileForm(await picture('png'));
  });

  beforeEach(() => {
    vi.resetAllMocks();
    row = { id: 3, avatarKey: OLD_KEY } as Portfolio;
    events = [];
    logged = [];
    storage = new MemoryStorage();
    storage.objects.set(OLD_KEY, {
      content: Buffer.from('old'),
      contentType: 'image/webp',
    });
    const store = storage.upload.bind(storage);
    uploads = vi
      .spyOn(storage, 'upload')
      .mockImplementation((key, file, type) => {
        events.push(`upload ${key}`);
        return store(key, file, type);
      });
    const drop = storage.deleteMany.bind(storage);
    deletions = vi.spyOn(storage, 'deleteMany').mockImplementation((keys) => {
      events.push(`delete ${keys.join()}`);
      return drop(keys);
    });
    vi.spyOn(Logger.prototype, 'error').mockImplementation((message) => {
      logged.push(String(message));
    });
    updateByUserId.mockImplementation(apply);
    service = new AvatarsService(
      new PortfoliosService(repository, {} as TemplatesService),
      repository,
      new StoredImagesService(storage, images),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const replace = (body = upload) => service.replace(7, fakeUpload(body));
  const keys = () => [...storage.objects.keys()];
  const newKey = () => events[0].replace('upload ', '');

  function commitThenFail(commit: boolean, after?: () => void) {
    const failure = new Error('connection lost');
    updateByUserId.mockImplementationOnce(
      async (userId: number, change: Change) => {
        if (commit) {
          await apply(userId, change);
        } else {
          change({ ...row! });
        }
        after?.();
        throw failure;
      },
    );
    return failure;
  }

  it('stores a new key, switches to it, then deletes the old one', async () => {
    await replace();

    const key = newKey();
    expect(key).toMatch(NEW_KEY);
    expect(events).toEqual([
      `upload ${key}`,
      `row ${key}`,
      `delete ${OLD_KEY}`,
    ]);
    expect(keys()).toEqual([key]);
    expect(storage.objects.get(key)?.contentType).toBe('image/webp');
  });

  it('deletes nothing for a first avatar', async () => {
    row!.avatarKey = null;
    await replace();
    expect(deletions).not.toHaveBeenCalled();
  });

  it('keeps the old avatar when the image is refused', async () => {
    await expect(replace(fileForm('<svg/>'))).rejects.toThrow(
      InvalidImageException,
    );
    expect(events).toEqual([]);
    expect(row!.avatarKey).toBe(OLD_KEY);
  });

  it('keeps the old avatar when the upload fails', async () => {
    uploads.mockImplementation((key) => {
      events.push(`upload ${key}`);
      return Promise.reject(new StorageUnavailableException());
    });

    await expect(replace()).rejects.toThrow(StorageUnavailableException);

    expect(events).toEqual([`upload ${newKey()}`, `delete ${newKey()}`]);
    expect(row!.avatarKey).toBe(OLD_KEY);
    expect(keys()).toEqual([OLD_KEY]);
  });

  it('deletes a file that arrives after the time limit', async () => {
    const arrival = Promise.withResolvers<void>();
    const started = Promise.withResolvers<void>();
    uploads.mockImplementation(async (key, content, type) => {
      events.push(`upload ${key}`);
      started.resolve();
      await arrival.promise;
      storage.objects.set(key, { content, contentType: type });
    });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const refused = expect(replace()).rejects.toThrow(
      StorageUnavailableException,
    );
    await started.promise;
    await vi.advanceTimersByTimeAsync(STORAGE_TIMEOUT_MS);
    await refused;
    vi.useRealTimers();

    arrival.resolve();

    await vi.waitFor(() => expect(events).toHaveLength(3));
    expect(keys()).toEqual([OLD_KEY]);
    expect(row!.avatarKey).toBe(OLD_KEY);
  });

  it('carries on when the failed switch had in fact happened', async () => {
    commitThenFail(true);

    await replace();

    const key = newKey();
    expect(row!.avatarKey).toBe(key);
    expect(keys()).toEqual([key]);
  });

  it('deletes the new file when the switch did not happen', async () => {
    const failure = commitThenFail(false);

    await expect(replace()).rejects.toBe(failure);

    expect(row!.avatarKey).toBe(OLD_KEY);
    expect(keys()).toEqual([OLD_KEY]);
  });

  it('deletes the new file when the row is gone after a failure', async () => {
    const failure = commitThenFail(false, () => (row = null));

    await expect(replace()).rejects.toBe(failure);

    expect(keys()).toEqual([OLD_KEY]);
  });

  it('keeps the new file when the row cannot be read again', async () => {
    const failure = commitThenFail(false);
    updateByUserId.mockRejectedValueOnce(
      Object.assign(new Error('down'), { code: 'ECONNREFUSED' }),
    );

    await expect(replace()).rejects.toBe(failure);

    expect(keys()).toEqual([OLD_KEY, newKey()]);
    expect(logged).toEqual([
      'An image could not be confirmed, its file is left to the cleanup: ECONNREFUSED',
    ]);
  });

  it('deletes the new file when the account is gone meanwhile', async () => {
    updateByUserId.mockResolvedValue(null);

    await expect(replace()).rejects.toThrow(PortfolioNotFoundException);

    expect(keys()).toEqual([OLD_KEY]);
  });

  it('logs a deletion that keeps failing, without the key', async () => {
    deletions.mockRejectedValue(new Error('down'));

    await replace();

    expect(deletions).toHaveBeenCalledTimes(3);
    expect(logged).toEqual(['A discarded image could not be deleted']);
  });

  it('works on one image at a time per account, then lets go', async () => {
    const first = replace();
    await expect(replace()).rejects.toThrow(UploadInProgressException);
    await expect(service.remove(7)).rejects.toThrow(UploadInProgressException);
    await first;
    await expect(replace(fileForm('nope'))).rejects.toThrow(
      InvalidImageException,
    );
    await replace();
  });

  it('forgets the avatar, then deletes its file', async () => {
    await service.remove(7);
    expect(events).toEqual(['row null', `delete ${OLD_KEY}`]);
    await service.remove(7);
    expect(events).toEqual(['row null', `delete ${OLD_KEY}`, 'row null']);
  });

  it('reports a missing portfolio and a missing avatar', async () => {
    await expect(service.getKey(7)).resolves.toBe(OLD_KEY);
    row!.avatarKey = null;
    await expect(service.getKey(7)).rejects.toThrow(AvatarNotFoundException);
    row = null;
    await expect(service.getKey(7)).rejects.toThrow(PortfolioNotFoundException);
    await expect(service.remove(7)).rejects.toThrow(PortfolioNotFoundException);
    await expect(replace()).rejects.toThrow(PortfolioNotFoundException);
  });

  it('leaves no temporary file behind', async () => {
    const previous = process.env.TMPDIR;
    const sandbox = await mkdtemp(join(tmpdir(), 'avatar-spec-'));
    process.env.TMPDIR = sandbox;
    try {
      await replace();
      await expect(replace(fileForm('nope'))).rejects.toThrow();
      expect(await readdir(sandbox)).toEqual([]);
    } finally {
      if (previous === undefined) {
        delete process.env.TMPDIR;
      } else {
        process.env.TMPDIR = previous;
      }
      await rm(sandbox, { recursive: true, force: true });
    }
  });
});
