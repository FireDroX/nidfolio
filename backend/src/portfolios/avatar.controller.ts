import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Put,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AvatarUploadRateLimit } from '../common/decorators/avatar-upload-rate-limit.decorator.js';
import { CurrentAccount } from '../common/decorators/current-account.decorator.js';
import { SessionGuard } from '../common/guards/session.guard.js';
import { StoredFileResponder } from '../storage/services/stored-file.responder.js';
import { User } from '../users/entities/user.entity.js';
import { AvatarsService } from './services/avatars.service.js';

@Controller('portfolio/avatar')
@UseGuards(SessionGuard)
export class AvatarController {
  constructor(
    private readonly avatars: AvatarsService,
    private readonly files: StoredFileResponder,
  ) {}

  @Get()
  async find(
    @CurrentAccount() account: User,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const key = await this.avatars.getKey(account.id);
    response.set('X-Content-Type-Options', 'nosniff');
    await this.files.send(request, response, key, 'no-store');
  }

  @Put()
  @HttpCode(HttpStatus.NO_CONTENT)
  @AvatarUploadRateLimit()
  async replace(
    @CurrentAccount() account: User,
    @Req() request: Request,
  ): Promise<void> {
    await this.avatars.replace(account.id, request);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentAccount() account: User): Promise<void> {
    await this.avatars.remove(account.id);
  }
}
