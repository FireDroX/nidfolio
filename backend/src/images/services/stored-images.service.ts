import { HttpException, Inject, Injectable, Logger } from '@nestjs/common';
import type { Request } from 'express';
import { randomBytes } from 'node:crypto';
import { errorReason } from '../../common/error-reason.js';
import { ImageTooLargeException } from '../../common/exceptions/images/image-too-large.exception.js';
import { withReceivedFile } from '../../common/uploads/file-receiver.js';
import { discardObjects } from '../../storage/discard-objects.js';
import type { StorageService } from '../../storage/services/storage.service.js';
import { withTimeLimit } from '../../storage/with-time-limit.js';
import { MAX_IMAGE_BYTES } from '../images.constants.js';
import {
  ImageEncoderService,
  type ImageSize,
} from './image-encoder.service.js';

export type ImageSlot = (
  change: (current: string | null) => string | null,
) => Promise<string | null>;

const RECEPTION = {
  maxBytes: MAX_IMAGE_BYTES,
  textPart: null,
  tooLarge: () => new ImageTooLargeException(),
};

@Injectable()
export class StoredImagesService {
  private readonly logger = new Logger(StoredImagesService.name);

  constructor(
    @Inject('StorageService') private readonly storage: StorageService,
    private readonly encoder: ImageEncoderService,
  ) {}

  async replace(
    request: Request,
    size: ImageSize,
    keyPrefix: string,
    slot: ImageSlot,
  ): Promise<string> {
    const image = await withReceivedFile(request, RECEPTION, ({ path }) =>
      this.encoder.encode(path, size),
    );
    const key = `${keyPrefix}-${randomBytes(16).toString('hex')}.webp`;
    await this.upload(key, image);
    await this.discard(await this.switchTo(slot, key));
    return key;
  }

  async remove(slot: ImageSlot): Promise<void> {
    let previousKey: string | null = null;
    await slot((current) => {
      previousKey = current;
      return null;
    });
    await this.discard(previousKey);
  }

  private async upload(key: string, image: Buffer): Promise<void> {
    try {
      await withTimeLimit(
        this.storage.upload(key, image, 'image/webp'),
        undefined,
        () => void this.discard(key),
      );
    } catch (error) {
      await this.discard(key);
      throw error;
    }
  }

  private async switchTo(slot: ImageSlot, key: string): Promise<string | null> {
    let previousKey: string | null = null;
    try {
      await slot((current) => {
        previousKey = current;
        return key;
      });
    } catch (error) {
      if (error instanceof HttpException) {
        await this.discard(key);
        throw error;
      }
      await this.confirmSwitch(slot, key, error);
    }
    return previousKey;
  }

  private async confirmSwitch(
    slot: ImageSlot,
    key: string,
    failure: unknown,
  ): Promise<void> {
    let current: string | null = null;
    try {
      current = await slot((unchanged) => unchanged);
    } catch (error) {
      if (!(error instanceof HttpException)) {
        this.logger.error(
          `An image could not be confirmed, its file is left to the cleanup: ${errorReason(error)}`,
        );
        throw failure;
      }
    }
    if (current !== key) {
      await this.discard(key);
      throw failure;
    }
  }

  private async discard(key: string | null): Promise<void> {
    if (key === null) {
      return;
    }
    await discardObjects(
      this.storage,
      () => [key],
      () => this.logger.error('A discarded image could not be deleted'),
    );
  }
}
