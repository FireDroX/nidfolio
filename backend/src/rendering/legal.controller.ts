import { Controller, Get, Inject, Req, Res, UseFilters } from '@nestjs/common';
import type { Request, Response } from 'express';
import { SITE_ROUTE } from '../common/variables.global.js';
import type { Origins } from '../origins/origins.interface.js';
import { SiteExceptionFilter } from './filters/site-exception.filter.js';
import type { LegalPage } from './interfaces/legal.interface.js';
import { sendProductPage } from './send-product-page.js';
import { LegalPagesService } from './services/legal-pages.service.js';
import { readRequestedLocale, readVisitorLocale } from './visitor-locale.js';

@Controller(SITE_ROUTE)
@UseFilters(SiteExceptionFilter)
export class LegalController {
  constructor(
    @Inject('Origins') private readonly origins: Origins,
    private readonly pages: LegalPagesService,
  ) {}

  @Get('legal')
  legal(@Req() request: Request, @Res() response: Response) {
    return this.send('legal', request, response);
  }

  @Get('privacy')
  privacy(@Req() request: Request, @Res() response: Response) {
    return this.send('privacy', request, response);
  }

  @Get('terms')
  terms(@Req() request: Request, @Res() response: Response) {
    return this.send('terms', request, response);
  }

  private async send(page: LegalPage, request: Request, response: Response) {
    const locale = readVisitorLocale(request);
    const html = await this.pages.render(
      page,
      locale,
      readRequestedLocale(request),
    );
    sendProductPage(response, this.origins, locale, html);
  }
}
