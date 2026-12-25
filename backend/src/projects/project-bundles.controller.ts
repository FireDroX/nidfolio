import {
  Body,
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
import { SchemaValidationPipe } from '../common/pipes/schema-validation.pipe.js';
import type { Origins } from '../origins/origins.interface.js';
import { User } from '../users/entities/user.entity.js';
import {
  CREATE_FROM_REPOSITORY_SCHEMA,
  CreateFromRepositoryDto,
  REPLACE_FROM_REPOSITORY_SCHEMA,
  ReplaceFromRepositoryDto,
} from './dto/github-bundle.dto.js';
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

  @Post('bundle/github')
  @ProjectUploadRateLimit()
  async createFromRepository(
    @CurrentAccount() account: User,
    @Req() request: Request,
    @Body(new SchemaValidationPipe(CREATE_FROM_REPOSITORY_SCHEMA))
    body: CreateFromRepositoryDto,
  ): Promise<ProjectBundleResponseDto> {
    return this.toResponse(
      await this.bundles.createFromRepository(account.id, request, body),
    );
  }

  @Put(':publicId/bundle/github')
  @ProjectUploadRateLimit()
  async replaceFromRepository(
    @CurrentAccount() account: User,
    @Param('publicId') publicId: string,
    @Req() request: Request,
    @Body(new SchemaValidationPipe(REPLACE_FROM_REPOSITORY_SCHEMA))
    body: ReplaceFromRepositoryDto,
  ): Promise<ProjectBundleResponseDto> {
    return this.toResponse(
      await this.bundles.replaceFromRepository(
        account.id,
        publicId,
        request,
        body,
      ),
    );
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
    ignored,
  }: UploadedBundle): ProjectBundleResponseDto {
    return {
      project: toProjectResponse(project, username, this.origins.site),
      warnings,
      ignored,
    };
  }
}
