import { Controller, Get, Inject, Req, Res, UseFilters } from '@nestjs/common';
import type { Request, Response } from 'express';
import { SITE_ROUTE } from '../common/variables.global.js';
import type { Origins } from '../origins/origins.interface.js';
import { SiteExceptionFilter } from './filters/site-exception.filter.js';
import { sendProductPage } from './send-product-page.js';
import { LandingPageService } from './services/landing-page.service.js';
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
    sendProductPage(response, this.origins, locale, html, "'self'");
  }
}
