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
import {
  EXAMPLE_ROUTE,
  ROBOTS_POLICY,
  SITE_ROUTE,
} from '../common/variables.global.js';
import type { Origins } from '../origins/origins.interface.js';
import { SiteExceptionFilter } from './filters/site-exception.filter.js';
import type { SitePageKey } from './interfaces/site-context.interface.js';
import { PAGE_CACHE_CONTROL } from './rendering.constants.js';
import { ExamplePortfolioService } from './services/example-portfolio.service.js';
import { SitePagesService } from './services/site-pages.service.js';
import { setSiteHeaders } from './site-security.js';

type ExampleQuery = Record<string, unknown>;

@Controller(`${SITE_ROUTE}/${EXAMPLE_ROUTE}`)
@UseFilters(SiteExceptionFilter)
export class ExamplePagesController {
  constructor(
    @Inject('Origins') private readonly origins: Origins,
    private readonly example: ExamplePortfolioService,
    private readonly pages: SitePagesService,
  ) {}

  @Get(':template')
  home(
    @Param('template') template: string,
    @Query() query: ExampleQuery,
    @Res() response: Response,
  ): Promise<void> {
    return this.send(response, query, template, 'home');
  }

  @Get(':template/about')
  about(
    @Param('template') template: string,
    @Query() query: ExampleQuery,
    @Res() response: Response,
  ): Promise<void> {
    return this.send(response, query, template, 'about');
  }

  @Get(':template/projects')
  projects(
    @Param('template') template: string,
    @Query() query: ExampleQuery,
    @Res() response: Response,
  ): Promise<void> {
    return this.send(response, query, template, 'projects');
  }

  @Get(':template/projects/:slug')
  project(
    @Param('template') template: string,
    @Param('slug') slug: string,
    @Query() query: ExampleQuery,
    @Res() response: Response,
  ): Promise<void> {
    return this.send(response, query, template, 'project', slug);
  }

  @Get(':template/projects/:slug/play')
  play(
    @Param('template') template: string,
    @Param('slug') slug: string,
    @Query() query: ExampleQuery,
    @Res() response: Response,
  ): Promise<void> {
    return this.send(response, query, template, 'project', slug, true);
  }

  @Get(':template/contact')
  contact(
    @Param('template') template: string,
    @Query() query: ExampleQuery,
    @Res() response: Response,
  ): Promise<void> {
    return this.send(response, query, template, 'contact');
  }

  @Get(':template/achievements')
  achievements(
    @Param('template') template: string,
    @Query() query: ExampleQuery,
    @Res() response: Response,
  ): Promise<void> {
    return this.send(response, query, template, 'achievements');
  }

  private async send(
    response: Response,
    query: ExampleQuery,
    template: string,
    pageKey: SitePageKey,
    projectSlug: string | null = null,
    fullPage = false,
  ): Promise<void> {
    const request = {
      pageKey,
      projectSlug,
      fullPage,
      locale: typeof query.lang === 'string' ? query.lang : null,
    };
    const portfolio = await this.example.find();
    if (portfolio === null) {
      throw new PageNotFoundException();
    }
    const { html, nonce, locale, frameOrigin } = await this.pages.renderExample(
      portfolio,
      template,
      request,
    );
    setSiteHeaders(response, {
      appOrigin: this.origins.app.origin,
      nonce,
      frameOrigin,
      frameAncestors: "'self'",
    });
    response
      .set({
        'Cache-Control': PAGE_CACHE_CONTROL,
        'Content-Language': locale,
        'X-Robots-Tag': ROBOTS_POLICY,
      })
      .type('html')
      .send(html);
  }
}
