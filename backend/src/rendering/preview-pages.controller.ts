import {
  All,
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
import { PREVIEW_ROUTE, SITE_ROUTE } from '../common/variables.global.js';
import type { Origins } from '../origins/origins.interface.js';
import {
  type PreviewedPortfolio,
  PreviewsService,
} from '../previews/services/previews.service.js';
import { ProjectsService } from '../projects/services/projects.service.js';
import { SiteExceptionFilter } from './filters/site-exception.filter.js';
import type { SitePageKey } from './interfaces/site-context.interface.js';
import { SiteImagesService } from './services/site-images.service.js';
import { SitePagesService } from './services/site-pages.service.js';
import { PREVIEW_HEADERS, setSiteHeaders } from './site-security.js';

type PreviewQuery = Record<string, unknown>;

@Controller(`${SITE_ROUTE}/${PREVIEW_ROUTE}/:token`)
@UseFilters(SiteExceptionFilter)
export class PreviewPagesController {
  constructor(
    @Inject('Origins') private readonly origins: Origins,
    private readonly previews: PreviewsService,
    private readonly pages: SitePagesService,
    private readonly projects: ProjectsService,
    private readonly images: SiteImagesService,
  ) {}

  @Get('assets/avatar')
  async avatar(
    @Param('token') token: string,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const { portfolio } = await this.find(token);
    await this.sendImage(request, response, portfolio.avatarKey);
  }

  @Get('assets/projects/:publicId/image')
  async projectImage(
    @Param('token') token: string,
    @Param('publicId') publicId: string,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const { portfolio } = await this.find(token);
    const projects = await this.projects.findPublished(portfolio.id);
    const project = projects.find((item) => item.publicId === publicId);
    await this.sendImage(request, response, project?.imageKey ?? null);
  }

  @Get()
  home(
    @Param('token') token: string,
    @Query() query: PreviewQuery,
    @Res() response: Response,
  ): Promise<void> {
    return this.send(response, query, token, 'home');
  }

  @Get('about')
  about(
    @Param('token') token: string,
    @Query() query: PreviewQuery,
    @Res() response: Response,
  ): Promise<void> {
    return this.send(response, query, token, 'about');
  }

  @Get('projects')
  projectList(
    @Param('token') token: string,
    @Query() query: PreviewQuery,
    @Res() response: Response,
  ): Promise<void> {
    return this.send(response, query, token, 'projects');
  }

  @Get('projects/:slug')
  project(
    @Param('token') token: string,
    @Param('slug') slug: string,
    @Query() query: PreviewQuery,
    @Res() response: Response,
  ): Promise<void> {
    return this.send(response, query, token, 'project', slug);
  }

  @Get('projects/:slug/play')
  play(
    @Param('token') token: string,
    @Param('slug') slug: string,
    @Query() query: PreviewQuery,
    @Res() response: Response,
  ): Promise<void> {
    return this.send(response, query, token, 'project', slug, true);
  }

  @Get('contact')
  contact(
    @Param('token') token: string,
    @Query() query: PreviewQuery,
    @Res() response: Response,
  ): Promise<void> {
    return this.send(response, query, token, 'contact');
  }

  @Get('achievements')
  achievements(
    @Param('token') token: string,
    @Query() query: PreviewQuery,
    @Res() response: Response,
  ): Promise<void> {
    return this.send(response, query, token, 'achievements');
  }

  @All(['', '{*path}'])
  notFound(): never {
    throw new PageNotFoundException();
  }

  private async find(token: string): Promise<PreviewedPortfolio> {
    const preview = await this.previews.find(token);
    if (preview === null) {
      throw new PageNotFoundException();
    }
    return preview;
  }

  private async send(
    response: Response,
    query: PreviewQuery,
    token: string,
    pageKey: SitePageKey,
    projectSlug: string | null = null,
    fullPage = false,
  ): Promise<void> {
    const { html, nonce, locale, frameOrigin } = await this.pages.renderPreview(
      await this.find(token),
      {
        pageKey,
        projectSlug,
        fullPage,
        locale: typeof query.lang === 'string' ? query.lang : null,
      },
    );
    setSiteHeaders(response, {
      appOrigin: this.origins.app.origin,
      nonce,
      frameOrigin,
    });
    response
      .set({ ...PREVIEW_HEADERS, 'Content-Language': locale })
      .type('html')
      .send(html);
  }

  private sendImage(
    request: Request,
    response: Response,
    key: string | null,
  ): Promise<void> {
    return this.images.send(
      request,
      response,
      key,
      PREVIEW_HEADERS['Cache-Control'],
      PREVIEW_HEADERS,
    );
  }
}
