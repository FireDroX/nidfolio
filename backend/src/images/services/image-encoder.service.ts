import { Injectable } from '@nestjs/common';
import { open } from 'node:fs/promises';
import sharp from 'sharp';
import { ImageServiceBusyException } from '../../common/exceptions/images/image-service-busy.exception.js';
import { ImageTooLargeException } from '../../common/exceptions/images/image-too-large.exception.js';
import { InvalidImageException } from '../../common/exceptions/images/invalid-image.exception.js';
import {
  formatOf,
  type ImageFormat,
  isComplete,
  SIGNATURE_BYTES,
} from '../image-format.js';
import {
  DECODE_TIMEOUT_SECONDS,
  MAX_IMAGE_PIXELS,
  MAX_IMAGE_SIDE,
  MAX_WAITING_IMAGES,
  WEBP_QUALITY,
} from '../images.constants.js';

sharp.cache(false);
sharp.concurrency(1);

export interface ImageSize {
  width: number;
  height: number;
}

async function readFormat(path: string): Promise<ImageFormat> {
  const handle = await open(path, 'r');
  try {
    const start = Buffer.alloc(SIGNATURE_BYTES);
    await handle.read(start, 0, start.length, 0);
    const format = formatOf(start);
    const { size } = await handle.stat();
    const last = Buffer.alloc(1);
    await handle.read(last, 0, 1, Math.max(size - 1, 0));
    if (format === null || !isComplete(format, last[0])) {
      throw new InvalidImageException();
    }
    return format;
  } finally {
    await handle.close();
  }
}

async function assertAcceptable(
  path: string,
  format: ImageFormat,
): Promise<void> {
  const header = await sharp(path, { limitInputPixels: false })
    .metadata()
    .catch(() => {
      throw new InvalidImageException();
    });
  if (header.format !== format) {
    throw new InvalidImageException();
  }
  const { width, height } = header;
  if (
    width > MAX_IMAGE_SIDE ||
    height > MAX_IMAGE_SIDE ||
    width * height > MAX_IMAGE_PIXELS
  ) {
    throw new ImageTooLargeException();
  }
}

async function reencode(path: string, size: ImageSize): Promise<Buffer> {
  await assertAcceptable(path, await readFormat(path));
  try {
    return await sharp(path, {
      animated: false,
      failOn: 'error',
      limitInputPixels: MAX_IMAGE_PIXELS,
      sequentialRead: false,
    })
      .autoOrient()
      .resize({ ...size, fit: 'cover', position: 'centre' })
      .toColourspace('srgb')
      .webp({ quality: WEBP_QUALITY })
      .timeout({ seconds: DECODE_TIMEOUT_SECONDS })
      .toBuffer();
  } catch {
    throw new InvalidImageException();
  }
}

@Injectable()
export class ImageEncoderService {
  private pending = 0;
  private last: Promise<void> = Promise.resolve();

  encode(path: string, size: ImageSize): Promise<Buffer> {
    return this.inTurn(() => reencode(path, size));
  }

  private async inTurn<T>(work: () => Promise<T>): Promise<T> {
    if (this.pending > MAX_WAITING_IMAGES) {
      throw new ImageServiceBusyException();
    }
    this.pending += 1;
    const previous = this.last;
    const turn = Promise.withResolvers<void>();
    this.last = turn.promise;
    try {
      await previous;
      return await work();
    } finally {
      this.pending -= 1;
      turn.resolve();
    }
  }
}
