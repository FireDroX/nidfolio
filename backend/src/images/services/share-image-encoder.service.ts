import { Injectable, Logger } from '@nestjs/common';
import sharp, { type OverlayOptions } from 'sharp';
import { ImageServiceBusyException } from '../../common/exceptions/images/image-service-busy.exception.js';
import { ImageTooLargeException } from '../../common/exceptions/images/image-too-large.exception.js';
import { InvalidImageException } from '../../common/exceptions/images/invalid-image.exception.js';
import { StorageObjectNotFoundException } from '../../common/exceptions/storage/storage-object-not-found.exception.js';
import { TurnQueue } from '../../common/turn-queue.js';
import { transformImage } from '../decode-image.js';
import {
  MAX_WAITING_SHARE_IMAGES,
  SHARE_IMAGE_QUALITY,
  SHARE_IMAGE_TIMEOUT_SECONDS,
} from '../images.constants.js';
import type { ShareCard } from '../share-card.interface.js';
import {
  PICTURE_FRAMES,
  type PictureFrame,
  type ShareTypefaces,
  writeShareImageSvg,
} from '../share-image-svg.js';
import { TextOutlinerService } from './text-outliner.service.js';

const UNUSABLE_PICTURE = [
  InvalidImageException,
  ImageTooLargeException,
  StorageObjectNotFoundException,
];

function cutOut(
  source: Buffer,
  { width, height, radius }: PictureFrame,
): Promise<Buffer> {
  const mask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" rx="${radius}"/></svg>`,
  );
  return transformImage(source, (image) =>
    image
      .resize({ width, height, fit: 'cover', position: 'centre' })
      .ensureAlpha()
      .composite([{ input: mask, blend: 'dest-in' }])
      .toColourspace('srgb')
      .png(),
  );
}

@Injectable()
export class ShareImageEncoderService {
  private readonly logger = new Logger(ShareImageEncoderService.name);
  private readonly turns = new TurnQueue(
    MAX_WAITING_SHARE_IMAGES,
    () => new ImageServiceBusyException(),
  );

  constructor(private readonly outliner: TextOutlinerService) {}

  encode(
    card: ShareCard,
    readPicture: () => Promise<Buffer | null>,
  ): Promise<Buffer> {
    return this.turns.run(async () => {
      const picture = await this.framePicture(card, readPicture);
      const svg = writeShareImageSvg(
        picture ? card : { ...card, picture: null },
        await this.loadTypefaces(card),
      );
      const image = sharp(Buffer.from(svg));
      return (picture ? image.composite([picture]) : image)
        .jpeg({ quality: SHARE_IMAGE_QUALITY, chromaSubsampling: '4:4:4' })
        .timeout({ seconds: SHARE_IMAGE_TIMEOUT_SECONDS })
        .toBuffer();
    });
  }

  private async framePicture(
    { picture }: ShareCard,
    readPicture: () => Promise<Buffer | null>,
  ): Promise<OverlayOptions | null> {
    if (picture === null) {
      return null;
    }
    const frame = PICTURE_FRAMES[picture.shape];
    let reason = 'it was refused';
    try {
      const source = await readPicture();
      if (source !== null) {
        const input = await cutOut(source, frame);
        return { input, left: frame.left, top: frame.top };
      }
    } catch (error) {
      if (!UNUSABLE_PICTURE.some((type) => error instanceof type)) {
        throw error;
      }
      reason = (error as Error).constructor.name;
    }
    this.logger.warn(`A share image was made without its picture: ${reason}`);
    return null;
  }

  private async loadTypefaces({ fonts }: ShareCard): Promise<ShareTypefaces> {
    const [title, author, text] = await Promise.all([
      this.outliner.typeface(fonts.display, 700),
      this.outliner.typeface(fonts.text, 600),
      this.outliner.typeface(fonts.text, 400),
    ]);
    return { title, author, text };
  }
}
