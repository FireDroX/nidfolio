import { Injectable } from '@nestjs/common';
import { transformImage } from '../decode-image.js';
import { MAX_WAITING_IMAGES, WEBP_QUALITY } from '../images.constants.js';
import { TurnQueue } from '../turn-queue.js';

export interface ImageSize {
  width: number;
  height: number;
}

@Injectable()
export class ImageEncoderService {
  private readonly turns = new TurnQueue(MAX_WAITING_IMAGES);

  encode(path: string, size: ImageSize): Promise<Buffer> {
    return this.turns.run(() =>
      transformImage(path, (image) =>
        image
          .resize({ ...size, fit: 'cover', position: 'centre' })
          .toColourspace('srgb')
          .webp({ quality: WEBP_QUALITY }),
      ),
    );
  }
}
