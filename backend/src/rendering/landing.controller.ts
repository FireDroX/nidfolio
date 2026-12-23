import { Controller, Get, Inject, Req, Res, UseFilters } from '@nestjs/common';
import type { Request, Response } from 'express';
import { SITE_ROUTE } from '../common/variables.global.js';
import type { Origins } from '../origins/origins.interface.js';
import { SiteExceptionFilter } from './filters/site-exception.filter.js';
import { PAGE_CACHE_CONTROL } from './rendering.constants.js';
import { LandingPageService } from './services/landing-page.service.js';
import { setSiteHeaders } from './site-security.js';
import { readRequestedLocale, readVisitorLocale } from './visitor-locale.js';

@Controller(SITE_ROUTE)
@UseFilters(SiteExceptionFilter)
export class LandingController {
  constructor(
    @Inject('Origins') private readonly origins: Origins,
    private readonly landing: LandingPageService,
  ) {}

  @Get()
  async home(@Req() request: Request, @Res() response: Response) {
    const locale = readVisitorLocale(request);
    const html = await this.landing.render(
      locale,
      readRequestedLocale(request),
    );
    setSiteHeaders(response, { appOrigin: this.origins.app.origin });
    response.vary('Accept-Language');
    response
      .set({
        'Cache-Control': PAGE_CACHE_CONTROL,
        'Content-Language': locale,
      })
      .type('html')
      .send(html);
  }
}
