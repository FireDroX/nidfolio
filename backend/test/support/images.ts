import sharp, { type Sharp } from 'sharp';
import { crc32, deflateSync } from 'node:zlib';

export type FixtureFormat = 'jpeg' | 'png' | 'webp' | 'gif';

export const FIXTURE_FORMATS: FixtureFormat[] = ['jpeg', 'png', 'webp', 'gif'];

export function canvas(
  width = 40,
  height = 30,
  background: string = '#0a7',
): Sharp {
  return sharp({
    create: { width, height, channels: 3, background },
    limitInputPixels: false,
  });
}

export function picture(
  format: FixtureFormat,
  width?: number,
  height?: number,
): Promise<Buffer> {
  return canvas(width, height)[format]().toBuffer();
}

export function animation(format: 'gif' | 'webp'): Promise<Buffer> {
  const frame = (color: number[]) =>
    Buffer.from(Array.from({ length: 16 * 16 }, () => color).flat());
  const frames = Buffer.concat([frame([255, 0, 0]), frame([0, 0, 255])]);
  return sharp(frames, {
    raw: { width: 16, height: 32, channels: 3, pageHeight: 16 },
  })
    [format]({ delay: [100, 100], loop: 0 })
    .toBuffer();
}

function chunk(type: string, data: Buffer): Buffer {
  const bytes = Buffer.alloc(12 + data.length);
  bytes.writeUInt32BE(data.length, 0);
  bytes.write(type, 4, 'latin1');
  data.copy(bytes, 8);
  bytes.writeUInt32BE(
    crc32(bytes.subarray(4, 8 + data.length)),
    8 + data.length,
  );
  return bytes;
}

export function declaredPng(width: number, height: number): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2], 8);
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.alloc(16))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
