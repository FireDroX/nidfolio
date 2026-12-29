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
import { SITE_ROUTE } from '../common/variables.global.js';
import type { Origins } from '../origins/origins.interface.js';
import { PortfoliosService } from '../portfolios/services/portfolios.service.js';
import { ProjectsService } from '../projects/services/projects.service.js';
import { SiteExceptionFilter } from './filters/site-exception.filter.js';
import {
  ASSET_CACHE_CONTROL,
  PAGE_CACHE_CONTROL,
  VERSIONED_ASSET_CACHE_CONTROL,
} from './rendering.constants.js';
import {
  type ShareImage,
  ShareImagesService,
} from './services/share-images.service.js';
import { SiteAssetsService } from './services/site-assets.service.js';
import { SiteImagesService } from './services/site-images.service.js';
import { setSiteHeaders } from './site-security.js';

@Controller(`${SITE_ROUTE}/assets`)
@UseFilters(SiteExceptionFilter)
export class SiteAssetsController {
  constructor(
    @Inject('Origins') private readonly origins: Origins,
    private readonly assets: SiteAssetsService,
    private readonly portfolios: PortfoliosService,
    private readonly projects: ProjectsService,
    private readonly images: SiteImagesService,
    private readonly shareImages: ShareImagesService,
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

  @Get('share.jpg')
  productShareImage(
    @Query('lang') lang: unknown,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    return this.sendShareImage(
      request,
      response,
      this.shareImages.findProduct(typeof lang === 'string' ? lang : null),
    );
  }

  @Get('portfolios/:username/avatar')
  async avatar(
    @Param('username') username: string,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const { avatarKey } = await this.portfolios.getPublished(username);
    await this.images.send(request, response, avatarKey, PAGE_CACHE_CONTROL);
  }

  @Get('portfolios/:username/share.jpg')
  portfolioShareImage(
    @Param('username') username: string,
    @Query('lang') lang: unknown,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    return this.sendShareImage(
      request,
      response,
      this.shareImages.find({
        username,
        projectSlug: null,
        lang: typeof lang === 'string' ? lang : null,
      }),
    );
  }

  @Get('portfolios/:username/projects/:slug/share.jpg')
  projectShareImage(
    @Param('username') username: string,
    @Param('slug') slug: string,
    @Query('lang') lang: unknown,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    return this.sendShareImage(
      request,
      response,
      this.shareImages.find({
        username,
        projectSlug: slug,
        lang: typeof lang === 'string' ? lang : null,
      }),
    );
  }

  @Get('projects/:publicId/image')
  async projectImage(
    @Param('publicId') publicId: string,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const { imageKey } = await this.projects.getPublishedByPublicId(publicId);
    await this.images.send(request, response, imageKey, PAGE_CACHE_CONTROL);
  }

  private async sendShareImage(
    request: Request,
    response: Response,
    found: ShareImage | Promise<ShareImage>,
  ): Promise<void> {
    const image = await found;
    setSiteHeaders(response, { appOrigin: this.origins.app.origin });
    response.set({
      'Cache-Control': PAGE_CACHE_CONTROL,
      ETag: `"${image.version}"`,
    });
    if (request.fresh) {
      response.status(304).end();
      return;
    }
    response.type('image/jpeg');
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    response.send(await this.shareImages.get(image));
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
}
