import {
  Controller,
  Get,
  Inject,
  Param,
  Query,
  Req,
  Res,
  UseFilters,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { PageNotFoundException } from '../common/exceptions/rendering/page-not-found.exception.js';
import { SITE_ROUTE } from '../common/variables.global.js';
import type { Origins } from '../origins/origins.interface.js';
import { PortfoliosService } from '../portfolios/services/portfolios.service.js';
import { ProjectsService } from '../projects/services/projects.service.js';
import { StoredFileResponder } from '../storage/services/stored-file.responder.js';
import { SiteExceptionFilter } from './filters/site-exception.filter.js';
import {
  ASSET_CACHE_CONTROL,
  MEDIA_CACHE_CONTROL,
  PAGE_CACHE_CONTROL,
  VERSIONED_ASSET_CACHE_CONTROL,
} from './rendering.constants.js';
import { SiteAssetsService } from './services/site-assets.service.js';
import { setSiteHeaders } from './site-security.js';

const IMAGE_KEY = /\.(avif|gif|jpe?g|png|webp)$/;

@Controller(`${SITE_ROUTE}/assets`)
@UseFilters(SiteExceptionFilter)
export class SiteAssetsController {
  constructor(
    @Inject('Origins') private readonly origins: Origins,
    private readonly assets: SiteAssetsService,
    private readonly portfolios: PortfoliosService,
    private readonly projects: ProjectsService,
    private readonly files: StoredFileResponder,
  ) {}

  @Get('platform/*path')
  platformFile(
    @Param('path') segments: string[],
    @Query('v') version: unknown,
    @Res() response: Response,
  ): void {
    this.sendFile(
      response,
      this.assets.resolvePlatformFile(segments.join('/')),
      version,
    );
  }

  @Get('templates/:slug/*path')
  templateFile(
    @Param('slug') slug: string,
    @Param('path') segments: string[],
    @Query('v') version: unknown,
    @Res() response: Response,
  ): void {
    this.sendFile(
      response,
      this.assets.resolveTemplateFile(slug, segments.join('/')),
      version,
    );
  }

  @Get('portfolios/:username/avatar')
  async avatar(
    @Param('username') username: string,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const { avatarKey } = await this.portfolios.getPublished(username);
    await this.sendImage(request, response, avatarKey, MEDIA_CACHE_CONTROL);
  }

  @Get('projects/:publicId/image')
  async projectImage(
    @Param('publicId') publicId: string,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const { imageKey } = await this.projects.getPublishedByPublicId(publicId);
    await this.sendImage(request, response, imageKey, PAGE_CACHE_CONTROL);
  }

  private sendFile(response: Response, file: string, version: unknown): void {
    const versionedCache =
      typeof version === 'string'
        ? VERSIONED_ASSET_CACHE_CONTROL
        : ASSET_CACHE_CONTROL;
    setSiteHeaders(response, { appOrigin: this.origins.app.origin });
    response.set(
      'Cache-Control',
      this.origins.isProduction ? versionedCache : PAGE_CACHE_CONTROL,
    );
    response.sendFile(file, { cacheControl: false, dotfiles: 'allow' });
  }

  private async sendImage(
    request: Request,
    response: Response,
    key: string | null,
    cacheControl: string,
  ): Promise<void> {
    if (key === null || !IMAGE_KEY.test(key)) {
      throw new PageNotFoundException();
    }
    setSiteHeaders(response, { appOrigin: this.origins.app.origin });
    await this.files.send(request, response, key, cacheControl);
  }
}
