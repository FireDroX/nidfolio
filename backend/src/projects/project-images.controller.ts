import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Put,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { CurrentAccount } from '../common/decorators/current-account.decorator.js';
import { ProjectImageUploadRateLimit } from '../common/decorators/project-image-upload-rate-limit.decorator.js';
import { SessionGuard } from '../common/guards/session.guard.js';
import { keyVersion } from '../storage/key-version.js';
import { StoredFileResponder } from '../storage/services/stored-file.responder.js';
import { User } from '../users/entities/user.entity.js';
import { ProjectImageResponseDto } from './dto/project-image-response.dto.js';
import { ProjectImagesService } from './services/project-images.service.js';

@Controller('portfolio/projects/:publicId/image')
@UseGuards(SessionGuard)
export class ProjectImagesController {
  constructor(
    private readonly images: ProjectImagesService,
    private readonly files: StoredFileResponder,
  ) {}

  @Get()
  async find(
    @CurrentAccount() account: User,
    @Param('publicId') publicId: string,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const key = await this.images.getKey(account.id, publicId);
    response.set('X-Content-Type-Options', 'nosniff');
    await this.files.send(request, response, key, 'no-store');
  }

  @Put()
  @ProjectImageUploadRateLimit()
  async replace(
    @CurrentAccount() account: User,
    @Param('publicId') publicId: string,
    @Req() request: Request,
  ): Promise<ProjectImageResponseDto> {
    const key = await this.images.replace(account.id, publicId, request);
    return { imageVersion: keyVersion(key) };
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentAccount() account: User,
    @Param('publicId') publicId: string,
  ): Promise<void> {
    await this.images.remove(account.id, publicId);
  }
}
