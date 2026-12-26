import { Body, Controller, Inject, Post, UseGuards } from '@nestjs/common';
import { CurrentAccount } from '../common/decorators/current-account.decorator.js';
import { RateLimit } from '../common/decorators/rate-limit.decorator.js';
import { SessionGuard } from '../common/guards/session.guard.js';
import { SchemaValidationPipe } from '../common/pipes/schema-validation.pipe.js';
import { PREVIEW_ROUTE } from '../common/variables.global.js';
import type { Origins } from '../origins/origins.interface.js';
import { User } from '../users/entities/user.entity.js';
import {
  CREATE_PREVIEW_SCHEMA,
  CreatePreviewDto,
} from './dto/create-preview.dto.js';
import { PreviewResponseDto } from './dto/preview-response.dto.js';
import { PreviewsService } from './services/previews.service.js';

@Controller('portfolio')
@UseGuards(SessionGuard)
export class PreviewsController {
  constructor(
    private readonly previews: PreviewsService,
    @Inject('Origins') private readonly origins: Origins,
  ) {}

  @Post('preview')
  @RateLimit('preview')
  async create(
    @CurrentAccount() account: User,
    @Body(new SchemaValidationPipe(CREATE_PREVIEW_SCHEMA))
    appearance: CreatePreviewDto,
  ): Promise<PreviewResponseDto> {
    const { token, expiresAt } = await this.previews.create(
      account,
      appearance,
    );
    return {
      url: new URL(`/${PREVIEW_ROUTE}/${token}`, this.origins.site).href,
      expiresAt: new Date(expiresAt).toISOString(),
    };
  }
}
