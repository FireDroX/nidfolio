import { Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AvatarNotFoundException } from '../../common/exceptions/portfolios/avatar-not-found.exception.js';
import { PortfolioNotFoundException } from '../../common/exceptions/portfolios/portfolio-not-found.exception.js';
import { OneAtATime } from '../../common/uploads/one-at-a-time.js';
import {
  type ImageSlot,
  StoredImagesService,
} from '../../images/services/stored-images.service.js';
import type { PortfolioRepository } from '../persistence/portfolio.repository.js';
import { PortfoliosService } from './portfolios.service.js';

export const AVATAR_SIZE = 512;

@Injectable()
export class AvatarsService {
  private readonly uploads = new OneAtATime();

  constructor(
    private readonly portfolios: PortfoliosService,
    @Inject('PortfoliosRepository')
    private readonly repository: PortfolioRepository,
    private readonly images: StoredImagesService,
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
      await this.images.replace(
        request,
        { width: AVATAR_SIZE, height: AVATAR_SIZE },
        `portfolios/${id}/avatar`,
        this.slot(userId),
      );
    });
  }

  remove(userId: number): Promise<void> {
    return this.uploads.run(userId, () =>
      this.images.remove(this.slot(userId)),
    );
  }

  private slot(userId: number): ImageSlot {
    return async (change) => {
      const portfolio = await this.repository.updateByUserId(
        userId,
        ({ avatarKey }) => ({ avatarKey: change(avatarKey) }),
      );
      if (portfolio === null) {
        throw new PortfolioNotFoundException();
      }
      return portfolio.avatarKey;
    };
  }
}
