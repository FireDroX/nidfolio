import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import {
  animation,
  canvas,
  declaredPng,
  FIXTURE_FORMATS,
  picture,
} from '../../../test/support/images.js';
import { ImageServiceBusyException } from '../../common/exceptions/images/image-service-busy.exception.js';
import { ImageTooLargeException } from '../../common/exceptions/images/image-too-large.exception.js';
import { InvalidImageException } from '../../common/exceptions/images/invalid-image.exception.js';
import { MAX_WAITING_IMAGES } from '../images.constants.js';
import { ImageEncoderService } from './image-encoder.service.js';

const SIZE = { width: 512, height: 512 };

type Colour = 'red' | 'green' | 'blue' | 'yellow';

const PORTRAIT_AND_LANDSCAPE = [
  [90, 60],
  [300, 900],
] as const;

const EXTREME_RATIOS = [
  [32, 16_384],
  [16_384, 32],
  [1, 16_384],
  [16_384, 1],
] as const;

function noiseBytes(length: number): Buffer {
  let seed = 1;
  return Buffer.from(
    Uint8Array.from({ length }, () => {
      seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0;
      return seed >>> 24;
    }),
  );
}

async function withPeakGrowth<T>(work: () => Promise<T>) {
  const before = process.memoryUsage.rss();
  let peak = before;
  const sample = () => {
    peak = Math.max(peak, process.memoryUsage.rss());
  };
  const timer = setInterval(sample, 1);
  try {
    const result = await work();
    sample();
    return { result, growth: peak - before };
  } finally {
    clearInterval(timer);
  }
}

describe('ImageEncoderService', () => {
  const encoder = new ImageEncoderService();
  let folder: string;
  let files = 0;

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'encoder-spec-'));
  });

  afterAll(() => rm(folder, { recursive: true, force: true }));

  async function save(content: Buffer | string): Promise<string> {
    files += 1;
    const path = join(folder, `input-${files}`);
    await writeFile(path, content);
    return path;
  }

  async function encode(content: Buffer | string, size = SIZE) {
    return encoder.encode(await save(content), size);
  }

  async function colourAt(image: Buffer, left: number, top: number) {
    const [red, green, blue] = await sharp(image)
      .extract({ left, top, width: 1, height: 1 })
      .raw()
      .toBuffer();
    const is = (value: number) => value > 180;
    const name: Record<string, Colour> = {
      'true,false,false': 'red',
      'false,true,false': 'green',
      'false,false,true': 'blue',
      'true,true,false': 'yellow',
    };
    return name[[is(red), is(green), is(blue)].join()];
  }

  it.each(FIXTURE_FORMATS)('turns a %s into a 512x512 WebP', async (format) => {
    const output = await encode(await picture(format));
    await expect(sharp(output).metadata()).resolves.toMatchObject({
      format: 'webp',
      width: 512,
      height: 512,
      space: 'srgb',
    });
  });

  it('crops to the centre and keeps transparency', async () => {
    const half = await sharp({
      create: {
        width: 20,
        height: 20,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .png()
      .toBuffer();
    const output = await encode(half);
    await expect(sharp(output).metadata()).resolves.toMatchObject({
      hasAlpha: true,
    });

    const stripes = await canvas(300, 100, '#f00')
      .composite([
        {
          input: await canvas(100, 100, '#00f').png().toBuffer(),
          left: 100,
          top: 0,
        },
      ])
      .png()
      .toBuffer();
    const cropped = await encode(stripes);
    await expect(colourAt(cropped, 5, 256)).resolves.toBe('blue');
    await expect(colourAt(cropped, 506, 256)).resolves.toBe('blue');
  });

  it('applies the EXIF orientation', async () => {
    const quadrant = (colour: string) =>
      canvas(32, 32, colour).png().toBuffer();
    const upright = await canvas(64, 64, '#f00')
      .composite([
        { input: await quadrant('#0f0'), left: 32, top: 0 },
        { input: await quadrant('#00f'), left: 0, top: 32 },
        { input: await quadrant('#ff0'), left: 32, top: 32 },
      ])
      .png()
      .toBuffer();
    const sideways = await sharp(upright)
      .jpeg({ quality: 100, chromaSubsampling: '4:4:4' })
      .withMetadata({ orientation: 6 })
      .toBuffer();

    const output = await encode(sideways);

    await expect(colourAt(output, 100, 100)).resolves.toBe('blue');
    await expect(colourAt(output, 400, 100)).resolves.toBe('red');
    await expect(colourAt(output, 400, 400)).resolves.toBe('green');
    expect((await sharp(output).metadata()).orientation).toBeUndefined();
  });

  const INSIDE = { width: 1600, height: 1600, fit: 'inside' } as const;

  it.each([
    ['wide', 3200, 1000, 1600, 500],
    ['tall', 1000, 4000, 400, 1600],
    ['small', 300, 200, 300, 200],
    ['one pixel wide', 1, 16_384, 1, 1600],
  ])(
    'fits a %s image inside the box without crop nor enlargement',
    async (_, width, height, expectedWidth, expectedHeight) => {
      const output = await encode(await picture('png', width, height), INSIDE);

      await expect(sharp(output).metadata()).resolves.toMatchObject({
        format: 'webp',
        width: expectedWidth,
        height: expectedHeight,
      });
    },
  );

  it('keeps the whole image, upright and without metadata, when fitting', async () => {
    const sideways = await canvas(3200, 1600)
      .composite([
        {
          input: await canvas(1600, 1600, '#00f').png().toBuffer(),
          left: 0,
          top: 0,
        },
      ])
      .jpeg()
      .withExif({ IFD0: { Copyright: 'Ada' } })
      .withMetadata({ orientation: 6 })
      .toBuffer();

    const output = await encode(sideways, INSIDE);

    const metadata = await sharp(output).metadata();
    expect(metadata).toMatchObject({ width: 800, height: 1600 });
    expect([metadata.exif, metadata.orientation]).toEqual([
      undefined,
      undefined,
    ]);
    await expect(colourAt(output, 400, 5)).resolves.toBe('blue');
    await expect(colourAt(output, 400, 1590)).resolves.not.toBe('blue');
  });

  it.each(['jpeg', 'png', 'webp'] as const)(
    'keeps no metadata of a %s, position included',
    async (format) => {
      const input = await canvas()
        [format]()
        .withExif({
          IFD0: { Copyright: 'Ada' },
          IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '48/1 51/1 0/1' },
        })
        .withIccProfile('p3')
        .withXmp('<x:xmpmeta xmlns:x="adobe:ns:meta/"></x:xmpmeta>')
        .toBuffer();
      const before = await sharp(input).metadata();
      expect(before).toMatchObject({
        exif: expect.anything() as Buffer,
        icc: expect.anything() as Buffer,
        xmp: expect.anything() as Buffer,
      });

      const output = await encode(input);

      const after = await sharp(output).metadata();
      expect([after.exif, after.icc, after.xmp, after.iptc]).toEqual([
        undefined,
        undefined,
        undefined,
        undefined,
      ]);
      for (const marker of ['EXIF', 'ICCP', 'XMP ', 'Ada']) {
        expect(output.includes(marker)).toBe(false);
      }
    },
  );

  it.each(['gif', 'webp'] as const)(
    'keeps the first frame of an animated %s',
    async (format) => {
      const input = await animation(format);
      expect((await sharp(input).metadata()).pages).toBe(2);

      const output = await encode(input);

      const metadata = await sharp(output, { animated: true }).metadata();
      expect(metadata.pages).toBeUndefined();
      expect(metadata).toMatchObject({ width: 512, height: 512 });
      await expect(colourAt(output, 256, 256)).resolves.toBe('red');
    },
  );

  it.each([
    [
      'an SVG',
      '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>',
    ],
    ['an HTML page', '<!doctype html><script>alert(1)</script>'],
    ['nothing', ''],
    ['text', 'just some words'],
    ['a signature alone', Buffer.from('89504e470d0a1a0a', 'hex')],
  ])('refuses %s', async (_, content) => {
    await expect(encode(content)).rejects.toThrow(InvalidImageException);
  });

  it.each(['tiff', 'avif'] as const)('refuses a %s image', async (format) => {
    const input = await canvas()[format]().toBuffer();
    await expect(encode(input)).rejects.toThrow(InvalidImageException);
  });

  it('refuses a file that starts like one format and is another', async () => {
    const disguised = Buffer.concat([
      Buffer.from('ffd8ff', 'hex'),
      await picture('png'),
    ]);
    await expect(encode(disguised)).rejects.toThrow(InvalidImageException);
  });

  it.each(
    FIXTURE_FORMATS.flatMap((format) =>
      PORTRAIT_AND_LANDSCAPE.map(
        ([width, height]) => [format, width, height] as const,
      ),
    ),
  )('refuses a truncated %s of %i by %i', async (format, width, height) => {
    const noise = noiseBytes(width * height * 3);
    const whole = await sharp(noise, { raw: { width, height, channels: 3 } })
      [format]()
      .toBuffer();
    await expect(encode(whole)).resolves.toBeInstanceOf(Buffer);
    for (const kept of [
      whole.length >> 1,
      Math.floor(whole.length * 0.85),
      whole.length - 20,
    ]) {
      await expect(encode(whole.subarray(0, kept))).rejects.toThrow(
        InvalidImageException,
      );
    }
  });

  it('refuses a GIF cut in a later frame', async () => {
    const whole = await animation('gif');
    await expect(encode(whole.subarray(0, -5))).rejects.toThrow(
      InvalidImageException,
    );
  });

  it.each([
    ['declares more pixels than allowed', 5001, 5000],
    ['declares a side too long', 16_385, 1],
    ['declares a giant size', 60_000, 60_000],
  ])('refuses an image that %s without decoding it', async (_, w, h) => {
    await expect(encode(declaredPng(w, h))).rejects.toThrow(
      ImageTooLargeException,
    );
  });

  it('refuses a small file holding too many pixels', async () => {
    const bomb = await picture('png', 5100, 5100);
    expect(bomb.length).toBeLessThan(1024 * 1024);
    await expect(encode(bomb)).rejects.toThrow(ImageTooLargeException);
  });

  it('accepts a 24 megapixel photo', async () => {
    const output = await encode(await picture('jpeg', 6000, 4000));
    await expect(sharp(output).metadata()).resolves.toMatchObject(SIZE);
  });

  it('refuses a 48 megapixel photo as too large', async () => {
    const photo = await picture('jpeg', 8000, 6000);
    await expect(encode(photo)).rejects.toThrow(
      new ImageTooLargeException().message,
    );
  });

  let stillSafeToRotate = true;

  it.each(
    EXTREME_RATIOS.flatMap(([width, height]) =>
      [3, 6, 8].map((orientation) => [width, height, orientation] as const),
    ),
  )(
    'turns a %i by %i image of orientation %i in little memory',
    async (width, height, orientation) => {
      expect(stillSafeToRotate).toBe(true);
      stillSafeToRotate = false;
      const path = await save(
        await canvas(width, height)
          .jpeg()
          .withMetadata({ orientation })
          .toBuffer(),
      );

      const { result, growth } = await withPeakGrowth(() =>
        encoder.encode(path, SIZE),
      );

      expect(growth).toBeLessThan(200 * 1024 * 1024);
      stillSafeToRotate = true;
      await expect(sharp(result).metadata()).resolves.toMatchObject(SIZE);
    },
  );

  it.each([
    [1, 16_384],
    [16_384, 1],
  ])(
    'handles a %i by %i image quickly and in little memory',
    async (width, height) => {
      const input = await picture('png', width, height);
      const before = process.memoryUsage.rss();
      const started = Date.now();

      const output = await encode(input);

      expect(Date.now() - started).toBeLessThan(5000);
      expect(process.memoryUsage.rss() - before).toBeLessThan(
        200 * 1024 * 1024,
      );
      await expect(sharp(output).metadata()).resolves.toMatchObject(SIZE);
    },
  );

  it('processes one image at a time and refuses beyond the queue', async () => {
    const path = await save(await picture('png'));
    const accepted = Array.from({ length: MAX_WAITING_IMAGES + 1 }, () =>
      encoder.encode(path, SIZE),
    );

    await expect(encoder.encode(path, SIZE)).rejects.toThrow(
      ImageServiceBusyException,
    );

    await expect(Promise.all(accepted)).resolves.toHaveLength(accepted.length);
    await expect(encoder.encode(path, SIZE)).resolves.toBeInstanceOf(Buffer);
  });

  it('moves on after a failure', async () => {
    const good = await save(await picture('png'));
    const bad = await save('not an image');
    const order: string[] = [];
    const track = (name: string, work: Promise<Buffer>) =>
      work.then(
        () => order.push(name),
        () => order.push(`${name} failed`),
      );

    await Promise.all([
      track('first', encoder.encode(good, SIZE)),
      track('second', encoder.encode(bad, SIZE)),
      track('third', encoder.encode(good, SIZE)),
    ]);

    expect(order).toEqual(['first', 'second failed', 'third']);
  });

  it('reports a file it cannot read as a failure of its own', async () => {
    await expect(
      encoder.encode(join(folder, 'missing'), SIZE),
    ).rejects.toMatchObject({ code: 'ENOENT' });
  });
});
