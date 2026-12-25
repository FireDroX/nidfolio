import { Logger, NotFoundException } from '@nestjs/common';
import sharp from 'sharp';
import { picture } from '../../../test/support/images.js';
import { MemoryStorage } from '../../../test/support/memory-storage.js';
import { fakeUpload, fileForm } from '../../../test/support/multipart.js';
import { ImageEncoderService } from './image-encoder.service.js';
import {
  type ImageSlot,
  StoredImagesService,
} from './stored-images.service.js';

const OLD_KEY = 'things/1/image-old.webp';
const SIZE = { width: 100, height: 100, fit: 'inside' } as const;

describe('StoredImagesService', () => {
  let storage: MemoryStorage;
  let service: StoredImagesService;
  let upload: Buffer;
  let current: string | null;

  const slot: ImageSlot = (change) => {
    current = change(current);
    return Promise.resolve(current);
  };

  beforeAll(async () => {
    upload = fileForm(await picture('png', 400, 200));
  });

  beforeEach(() => {
    current = OLD_KEY;
    storage = new MemoryStorage();
    storage.objects.set(OLD_KEY, {
      content: Buffer.from('old'),
      contentType: 'image/webp',
    });
    service = new StoredImagesService(storage, new ImageEncoderService());
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const replace = (into: ImageSlot = slot) =>
    service.replace(fakeUpload(upload), SIZE, 'things/1/image', into);
  const keys = () => [...storage.objects.keys()];

  it('stores the encoded image under the prefix and returns its key', async () => {
    const key = await replace();

    expect(key).toMatch(/^things\/1\/image-[0-9a-f]{32}\.webp$/);
    expect(current).toBe(key);
    expect(keys()).toEqual([key]);
    await expect(
      sharp(storage.objects.get(key)!.content).metadata(),
    ).resolves.toMatchObject({ format: 'webp', width: 100, height: 50 });
  });

  it('discards the new file when the target is gone', async () => {
    const gone = new NotFoundException();

    await expect(replace(() => Promise.reject(gone))).rejects.toBe(gone);

    expect(keys()).toEqual([OLD_KEY]);
  });

  it('discards the new file when the target is gone after a failure', async () => {
    const failure = new Error('connection lost');
    const into = vi
      .fn<ImageSlot>()
      .mockRejectedValueOnce(failure)
      .mockRejectedValueOnce(new NotFoundException());

    await expect(replace(into)).rejects.toBe(failure);

    expect(keys()).toEqual([OLD_KEY]);
  });

  it('keeps the previous file when the image is refused', async () => {
    await expect(
      service.replace(fakeUpload(fileForm('nope')), SIZE, 'things/1', slot),
    ).rejects.toThrow();

    expect(current).toBe(OLD_KEY);
    expect(keys()).toEqual([OLD_KEY]);
  });

  it('forgets the image, then deletes its file', async () => {
    await service.remove(slot);

    expect(current).toBeNull();
    expect(keys()).toEqual([]);
    await service.remove(slot);
  });

  it('keeps the file when the removal cannot be recorded', async () => {
    const failure = new Error('database down');

    await expect(service.remove(() => Promise.reject(failure))).rejects.toBe(
      failure,
    );

    expect(keys()).toEqual([OLD_KEY]);
  });
});
