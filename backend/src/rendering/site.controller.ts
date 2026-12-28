import {
  Controller,
  Get,
  Inject,
  Param,
  Query,
  Res,
  UseFilters,
} from '@nestjs/common';
import type { Response } from 'express';
import { PageNotFoundException } from '../common/exceptions/rendering/page-not-found.exception.js';
import { SITE_ROUTE } from '../common/variables.global.js';
import type { Origins } from '../origins/origins.interface.js';
import { SiteExceptionFilter } from './filters/site-exception.filter.js';
import type { SitePageKey } from './interfaces/site-context.interface.js';
import { PAGE_CACHE_CONTROL } from './rendering.constants.js';
import { SitePagesService } from './services/site-pages.service.js';
import { setSiteHeaders } from './site-security.js';

type SiteQuery = Record<string, unknown>;

@Controller(SITE_ROUTE)
@UseFilters(SiteExceptionFilter)
export class SiteController {
  constructor(
    @Inject('Origins') private readonly origins: Origins,
    private readonly pages: SitePagesService,
  ) {}

  @Get(':username')
  home(
    @Param('username') username: string,
    @Query() query: SiteQuery,
    @Res() response: Response,
  ): Promise<void> {
    return this.send(response, query, username, 'home');
  }

  @Get(':username/about')
  about(
    @Param('username') username: string,
    @Query() query: SiteQuery,
    @Res() response: Response,
  ): Promise<void> {
    return this.send(response, query, username, 'about');
  }

  @Get(':username/projects')
  projects(
    @Param('username') username: string,
    @Query() query: SiteQuery,
    @Res() response: Response,
  ): Promise<void> {
    return this.send(response, query, username, 'projects');
  }

  @Get(':username/projects/:slug')
  project(
    @Param('username') username: string,
    @Param('slug') slug: string,
    @Query() query: SiteQuery,
    @Res() response: Response,
  ): Promise<void> {
    return this.send(response, query, username, 'project', slug);
  }

  @Get(':username/projects/:slug/play')
  play(
    @Param('username') username: string,
    @Param('slug') slug: string,
    @Query() query: SiteQuery,
    @Res() response: Response,
  ): Promise<void> {
    return this.send(response, query, username, 'project', slug, true);
  }

  @Get(':username/contact')
  contact(
    @Param('username') username: string,
    @Query() query: SiteQuery,
    @Res() response: Response,
  ): Promise<void> {
    return this.send(response, query, username, 'contact');
  }

  @Get(':username/achievements')
  achievements(
    @Param('username') username: string,
    @Query() query: SiteQuery,
    @Res() response: Response,
  ): Promise<void> {
    return this.send(response, query, username, 'achievements');
  }

  @Get('{*path}')
  notFound(): never {
    throw new PageNotFoundException();
  }

  private async send(
    response: Response,
    query: SiteQuery,
    username: string,
    pageKey: SitePageKey,
    projectSlug: string | null = null,
    fullPage = false,
  ): Promise<void> {
    const readText = (value: unknown) =>
      typeof value === 'string' ? value : null;
    const { html, nonce, locale, frameOrigin } = await this.pages.render({
      username,
      pageKey,
      projectSlug,
      fullPage,
      locale: readText(query.lang),
      template: readText(query.template),
    });
    setSiteHeaders(response, {
      appOrigin: this.origins.app.origin,
      nonce,
      frameOrigin,
    });
    response
      .set({
        'Cache-Control': PAGE_CACHE_CONTROL,
        'Content-Language': locale,
      })
      .type('html')
      .send(html);
  }
}
