import {
  Controller,
  Get,
  Inject,
  Param,
  Req,
  Res,
  UseFilters,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { promisify } from 'node:util';
import { gunzip } from 'node:zlib';
import { PageNotFoundException } from '../common/exceptions/rendering/page-not-found.exception.js';
import { SITE_ROUTE } from '../common/variables.global.js';
import type { Origins } from '../origins/origins.interface.js';
import { SiteExceptionFilter } from './filters/site-exception.filter.js';
import { toSitemapIndex } from './mappers/sitemap.mapper.js';
import { PAGE_CACHE_CONTROL } from './rendering.constants.js';
import { SitemapService } from './services/sitemap.service.js';
import { setSiteHeaders } from './site-security.js';

const FILE_NUMBER_PATTERN = /^[1-9]\d{0,4}$/;
const TEXT_TYPE = 'text/plain; charset=utf-8';
const XML_TYPE = 'application/xml; charset=utf-8';

const decompress = promisify(gunzip);

@Controller(SITE_ROUTE)
@UseFilters(SiteExceptionFilter)
export class IndexingController {
  constructor(
    @Inject('Origins') private readonly origins: Origins,
    private readonly sitemap: SitemapService,
  ) {}

  @Get('robots.txt')
  robots(@Res() response: Response): void {
    const lines = ['User-agent: *', 'Disallow:'];
    if (this.origins.isProduction) {
      lines.push('', `Sitemap: ${this.toAddress('/sitemap.xml')}`);
    }
    this.send(response, TEXT_TYPE, `${lines.join('\n')}\n`);
  }

  @Get('sitemap.xml')
  async index(@Res() response: Response): Promise<void> {
    const files = await this.sitemap.getFiles();
    const addresses = files.map((_, index) =>
      this.toAddress(`/sitemap-${index + 1}.xml`),
    );
    this.send(response, XML_TYPE, toSitemapIndex(addresses));
  }

  @Get('sitemap-:page.xml')
  async file(
    @Param('page') page: string,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const files = FILE_NUMBER_PATTERN.test(page)
      ? await this.sitemap.getFiles()
      : [];
    const file = files[Number(page) - 1];
    if (file === undefined) {
      throw new PageNotFoundException();
    }
    response.vary('Accept-Encoding');
    if (request.acceptsEncodings('gzip')) {
      response.set('Content-Encoding', 'gzip');
      this.send(response, XML_TYPE, file);
    } else {
      this.send(response, XML_TYPE, await decompress(file));
    }
  }

  private toAddress(pathname: string): string {
    return new URL(pathname, this.origins.site).href;
  }

  private send(response: Response, type: string, body: string | Buffer): void {
    setSiteHeaders(response, { appOrigin: this.origins.app.origin });
    response.set('Cache-Control', PAGE_CACHE_CONTROL).type(type).send(body);
  }
}
