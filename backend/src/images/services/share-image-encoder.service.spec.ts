import { Logger } from '@nestjs/common';
import type { MockInstance } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { compareImages } from '../../../test/support/compare-images.js';
import { canvas, declaredPng } from '../../../test/support/images.js';
import { StorageObjectNotFoundException } from '../../common/exceptions/storage/storage-object-not-found.exception.js';
import { StorageUnavailableException } from '../../common/exceptions/storage/storage-unavailable.exception.js';
import type { ShareCard } from '../share-card.interface.js';
import { ShareImageEncoderService } from './share-image-encoder.service.js';
import { TextOutlinerService } from './text-outliner.service.js';

const FIXTURES = path.resolve(
  import.meta.dirname,
  '../../../test/fixtures/share-images',
);
const REFERENCE = path.join(FIXTURES, 'reference.jpg');

const noPicture = () => Promise.resolve(null);

async function pixelAt(image: Buffer, x: number, y: number) {
  const data = await sharp(image)
    .extract({ left: x, top: y, width: 1, height: 1 })
    .raw()
    .toBuffer();
  return [...data];
}

function expectColour(actual: number[], expected: number[]) {
  expected.forEach((value, channel) =>
    expect(Math.abs(actual[channel] - value)).toBeLessThan(8),
  );
}

describe('ShareImageEncoderService', () => {
  const encoder = new ShareImageEncoderService(new TextOutlinerService());
  let card: ShareCard;
  let warn: MockInstance<Logger['warn']>;

  beforeAll(async () => {
    card = JSON.parse(
      await readFile(path.join(FIXTURES, 'card.json'), 'utf8'),
    ) as ShareCard;
  });

  beforeEach(() => {
    warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
  });

  afterEach(() => warn.mockRestore());

  const withPicture = (shape: 'circle' | 'thumbnail'): ShareCard => ({
    ...card,
    picture: { key: 'portfolios/1/secret-key.png', shape },
  });

  it('writes a JPEG of 1200 × 630 without metadata', async () => {
    const image = await encoder.encode(card, noPicture);
    const { format, width, height, exif, icc, xmp, chromaSubsampling } =
      await sharp(image).metadata();

    expect({ format, width, height }).toEqual({
      format: 'jpeg',
      width: 1200,
      height: 630,
    });
    expect([exif, icc, xmp]).toEqual([undefined, undefined, undefined]);
    expect(chromaSubsampling).toBe('4:4:4');
  });

  it('renders the reference card with the fonts of the platform', async () => {
    const image = await encoder.encode(card, noPicture);

    await expect(compareImages(REFERENCE, image)).resolves.toMatchObject({
      matches: true,
    });
  });

  it.each([
    { display: 'inter', text: 'dm-mono' },
    { display: 'urbanist', text: 'inter' },
  ] as const)(
    'tells another font apart from the reference: %j',
    async (fonts) => {
      const image = await encoder.encode({ ...card, fonts }, noPicture);

      await expect(compareImages(REFERENCE, image)).resolves.toMatchObject({
        matches: false,
      });
    },
  );

  it.each([
    ['circle', 960, 315, [805, 160]],
    ['thumbnail', 880, 315, [642, 167]],
  ] as const)('cuts the picture as a %s', async (shape, x, y, corner) => {
    const source = await canvas(90, 300, '#00ff00').png().toBuffer();
    const image = await encoder.encode(withPicture(shape), () =>
      Promise.resolve(source),
    );

    expectColour(await pixelAt(image, x, y), [0, 255, 0]);
    expectColour(await pixelAt(image, corner[0], corner[1]), [14, 14, 14]);
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([
    ['is missing', () => Promise.reject(new StorageObjectNotFoundException())],
    ['is not an image', () => Promise.resolve(Buffer.from('<svg/>'))],
    ['is cut short', () => canvas().png().toBuffer().then(cutShort)],
    ['has too many pixels', () => Promise.resolve(declaredPng(20_000, 20_000))],
    ['is refused', noPicture],
  ])('goes on without a picture that %s', async (_, readPicture) => {
    const image = await encoder.encode(withPicture('circle'), readPicture);

    expect(image.equals(await encoder.encode(card, noPicture))).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).not.toContain('secret-key');
  });

  it('fails when the storage does', async () => {
    await expect(
      encoder.encode(withPicture('circle'), () =>
        Promise.reject(new StorageUnavailableException()),
      ),
    ).rejects.toThrow(StorageUnavailableException);
  });
});

function cutShort(image: Buffer): Buffer {
  return image.subarray(0, image.length / 2);
}
