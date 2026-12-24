import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Request } from 'express';
import { randomBytes } from 'node:crypto';
import { errorReason } from '../../common/error-reason.js';
import { ImageTooLargeException } from '../../common/exceptions/images/image-too-large.exception.js';
import { AvatarNotFoundException } from '../../common/exceptions/portfolios/avatar-not-found.exception.js';
import { PortfolioNotFoundException } from '../../common/exceptions/portfolios/portfolio-not-found.exception.js';
import { withReceivedFile } from '../../common/uploads/file-receiver.js';
import { OneAtATime } from '../../common/uploads/one-at-a-time.js';
import { MAX_IMAGE_BYTES } from '../../images/images.constants.js';
import { ImageEncoderService } from '../../images/services/image-encoder.service.js';
import { discardObjects } from '../../storage/discard-objects.js';
import type { StorageService } from '../../storage/services/storage.service.js';
import { withTimeLimit } from '../../storage/with-time-limit.js';
import type { Portfolio } from '../entities/portfolio.entity.js';
import type { PortfolioRepository } from '../persistence/portfolio.repository.js';
import { PortfoliosService } from './portfolios.service.js';

export const AVATAR_SIZE = 512;

const RECEPTION = {
  maxBytes: MAX_IMAGE_BYTES,
  textPart: null,
  tooLarge: () => new ImageTooLargeException(),
};

@Injectable()
export class AvatarsService {
  private readonly logger = new Logger(AvatarsService.name);
  private readonly uploads = new OneAtATime();

  constructor(
    private readonly portfolios: PortfoliosService,
    @Inject('PortfoliosRepository')
    private readonly repository: PortfolioRepository,
    @Inject('StorageService') private readonly storage: StorageService,
    private readonly images: ImageEncoderService,
  ) {}

  async getKey(userId: number): Promise<string> {
    const { avatarKey } = await this.portfolios.getOwn(userId);
    if (avatarKey === null) {
      throw new AvatarNotFoundException();
    }
    return avatarKey;
  }

  replace(userId: number, request: Request): Promise<void> {
    return this.uploads.run(userId, async () => {
      const { id } = await this.portfolios.getOwn(userId);
      const image = await withReceivedFile(request, RECEPTION, ({ path }) =>
        this.images.encode(path, { width: AVATAR_SIZE, height: AVATAR_SIZE }),
      );
      const key = `portfolios/${id}/avatar-${randomBytes(16).toString('hex')}.webp`;
      await this.upload(key, image);
      await this.discard(await this.switchTo(userId, key));
    });
  }

  remove(userId: number): Promise<void> {
    return this.uploads.run(userId, async () => {
      let previousKey: string | null = null;
      const portfolio = await this.repository.updateByUserId(
        userId,
        ({ avatarKey }) => {
          previousKey = avatarKey;
          return { avatarKey: null };
        },
      );
      if (portfolio === null) {
        throw new PortfolioNotFoundException();
      }
      await this.discard(previousKey);
    });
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

  private async switchTo(userId: number, key: string): Promise<string | null> {
    let previousKey: string | null = null;
    let portfolio: Portfolio | null;
    try {
      portfolio = await this.repository.updateByUserId(
        userId,
        ({ avatarKey }) => {
          previousKey = avatarKey;
          return { avatarKey: key };
        },
      );
    } catch (error) {
      await this.confirmSwitch(userId, key, error);
      return previousKey;
    }
    if (portfolio === null) {
      await this.discard(key);
      throw new PortfolioNotFoundException();
    }
    return previousKey;
  }

  private async confirmSwitch(
    userId: number,
    key: string,
    failure: unknown,
  ): Promise<void> {
    let current: Portfolio | null;
    try {
      current = await this.repository.updateByUserId(userId, () => ({}));
    } catch (error) {
      this.logger.error(
        `An avatar could not be confirmed, its file is left to the cleanup: ${errorReason(error)}`,
      );
      throw failure;
    }
    if (current?.avatarKey !== key) {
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
      () => this.logger.error('A discarded avatar could not be deleted'),
    );
  }
}
