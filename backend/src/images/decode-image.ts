import { open } from 'node:fs/promises';
import sharp, { type Sharp } from 'sharp';
import { ImageTooLargeException } from '../common/exceptions/images/image-too-large.exception.js';
import { InvalidImageException } from '../common/exceptions/images/invalid-image.exception.js';
import {
  formatOf,
  type ImageFormat,
  isComplete,
  SIGNATURE_BYTES,
} from './image-format.js';
import {
  DECODE_TIMEOUT_SECONDS,
  MAX_IMAGE_PIXELS,
  MAX_IMAGE_SIDE,
} from './images.constants.js';

sharp.cache(false);
sharp.concurrency(1);

export type ImageInput = string | Buffer;

interface Ends {
  start: Buffer;
  lastByte: number;
}

async function readEnds(input: ImageInput): Promise<Ends> {
  if (typeof input !== 'string') {
    return {
      start: input.subarray(0, SIGNATURE_BYTES),
      lastByte: input.at(-1) ?? 0,
    };
  }
  const handle = await open(input, 'r');
  try {
    const start = Buffer.alloc(SIGNATURE_BYTES);
    await handle.read(start, 0, start.length, 0);
    const { size } = await handle.stat();
    const last = Buffer.alloc(1);
    await handle.read(last, 0, 1, Math.max(size - 1, 0));
    return { start, lastByte: last[0] };
  } finally {
    await handle.close();
  }
}

async function readFormat(input: ImageInput): Promise<ImageFormat> {
  const { start, lastByte } = await readEnds(input);
  const format = formatOf(start);
  if (format === null || !isComplete(format, lastByte)) {
    throw new InvalidImageException();
  }
  return format;
}

async function assertAcceptable(
  input: ImageInput,
  format: ImageFormat,
): Promise<void> {
  const header = await sharp(input, { limitInputPixels: false })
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

export async function transformImage(
  input: ImageInput,
  transform: (image: Sharp) => Sharp,
): Promise<Buffer> {
  await assertAcceptable(input, await readFormat(input));
  try {
    const image = sharp(input, {
      animated: false,
      failOn: 'error',
      limitInputPixels: MAX_IMAGE_PIXELS,
      sequentialRead: false,
    }).autoOrient();
    return await transform(image)
      .timeout({ seconds: DECODE_TIMEOUT_SECONDS })
      .toBuffer();
  } catch {
    throw new InvalidImageException();
  }
}
