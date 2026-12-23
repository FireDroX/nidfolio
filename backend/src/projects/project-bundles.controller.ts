import {
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { CurrentAccount } from '../common/decorators/current-account.decorator.js';
import { ProjectUploadRateLimit } from '../common/decorators/project-upload-rate-limit.decorator.js';
import { SessionGuard } from '../common/guards/session.guard.js';
import type { Origins } from '../origins/origins.interface.js';
import { User } from '../users/entities/user.entity.js';
import { ProjectBundleResponseDto } from './dto/project-bundle-response.dto.js';
import { toProjectResponse } from './mappers/project-response.mapper.js';
import {
  ProjectBundlesService,
  type UploadedBundle,
} from './services/project-bundles.service.js';

@Controller('portfolio/projects')
@UseGuards(SessionGuard)
export class ProjectBundlesController {
  constructor(
    private readonly bundles: ProjectBundlesService,
    @Inject('Origins') private readonly origins: Origins,
  ) {}

  @Post('bundle')
  @ProjectUploadRateLimit()
  async create(
    @CurrentAccount() account: User,
    @Req() request: Request,
  ): Promise<ProjectBundleResponseDto> {
    return this.toResponse(await this.bundles.create(account.id, request));
  }

  @Put(':publicId/bundle')
  @ProjectUploadRateLimit()
  async replace(
    @CurrentAccount() account: User,
    @Param('publicId') publicId: string,
    @Req() request: Request,
  ): Promise<ProjectBundleResponseDto> {
    return this.toResponse(
      await this.bundles.replace(account.id, publicId, request),
    );
  }

  @Delete(':publicId/bundle')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentAccount() account: User,
    @Param('publicId') publicId: string,
  ): Promise<void> {
    await this.bundles.remove(account.id, publicId);
  }

  private toResponse({
    project,
    username,
    warnings,
  }: UploadedBundle): ProjectBundleResponseDto {
    return {
      project: toProjectResponse(project, username, this.origins.site),
      warnings,
    };
  }
}
