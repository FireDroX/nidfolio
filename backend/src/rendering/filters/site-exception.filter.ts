import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { errorReason } from '../../common/error-reason.js';
import { PortfolioNotFoundException } from '../../common/exceptions/portfolios/portfolio-not-found.exception.js';
import { ProjectNotFoundException } from '../../common/exceptions/projects/project-not-found.exception.js';
import { PageNotFoundException } from '../../common/exceptions/rendering/page-not-found.exception.js';
import { StorageObjectNotFoundException } from '../../common/exceptions/storage/storage-object-not-found.exception.js';
import { PREVIEW_ROUTE, SITE_ROUTE } from '../../common/variables.global.js';
import { transactionOf } from '../../monitoring/error-event.js';
import { ErrorTrackerService } from '../../monitoring/services/error-tracker.service.js';
import type { Origins } from '../../origins/origins.interface.js';
import type { Locale } from '../../portfolios/entities/localized-text.js';
import type { Messages } from '../messages/messages.interface.js';
import { MESSAGES } from '../messages/messages.js';
import {
  type ErrorPageLink,
  LiquidRendererService,
} from '../services/liquid-renderer.service.js';
import {
  type NotFoundPortfolio,
  SitePagesService,
} from '../services/site-pages.service.js';
import { PREVIEW_HEADERS, setSiteHeaders } from '../site-security.js';
import { readVisitorLocale } from '../visitor-locale.js';

const PREVIEW_PATH = new RegExp(`^/${SITE_ROUTE}/${PREVIEW_ROUTE}(/|$)`, 'i');

const NOT_FOUND_EXCEPTIONS = [
  PageNotFoundException,
  PortfolioNotFoundException,
  ProjectNotFoundException,
  StorageObjectNotFoundException,
];

@Catch()
@Injectable()
export class SiteExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(SiteExceptionFilter.name);

  constructor(
    @Inject('Origins') private readonly origins: Origins,
    private readonly renderer: LiquidRendererService,
    private readonly pages: SitePagesService,
    private readonly tracker: ErrorTrackerService,
  ) {}

  async catch(exception: unknown, host: ArgumentsHost): Promise<void> {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    if (response.headersSent) {
      response.destroy();
      return;
    }

    const status = this.statusOf(exception);
    if (status >= 500) {
      this.logger.error(
        `A page could not be served: ${errorReason(exception)}`,
      );
      this.tracker.captureUnexpected(exception, transactionOf(request));
    }
    const locale = readVisitorLocale(request);
    const messages = MESSAGES[locale];
    const isPreview = PREVIEW_PATH.test(request.path);
    const portfolio =
      status === 404 &&
      !isPreview &&
      !(exception instanceof PortfolioNotFoundException)
        ? await this.findPortfolio(request, locale)
        : null;
    const html = await this.renderer.renderError(
      {
        status,
        locale,
        title:
          status >= 500 ? messages.failure_title : messages.not_found_title,
        text: status >= 500 ? messages.failure_text : messages.not_found_text,
        links:
          status >= 500
            ? []
            : this.toLinks(messages, locale, portfolio?.username),
        app_name: this.origins.appName,
      },
      portfolio?.achievements,
    );
    for (const name of ['Content-Length', 'ETag', 'Last-Modified']) {
      response.removeHeader(name);
    }
    setSiteHeaders(response, { appOrigin: this.origins.app.origin });
    response
      .status(status)
      .set({
        'Cache-Control': 'no-store',
        'Content-Language': locale,
        ...(isPreview && PREVIEW_HEADERS),
      })
      .type('html')
      .send(html);
  }

  private toLinks(
    messages: Messages,
    locale: Locale,
    username: string | undefined,
  ): ErrorPageLink[] {
    const home = {
      label: messages.not_found_home,
      url: `/?lang=${locale}`,
    };
    return username === undefined
      ? [home]
      : [
          {
            label: messages.not_found_portfolio,
            url: `/${username}?lang=${locale}`,
          },
          home,
        ];
  }

  private async findPortfolio(
    request: Request,
    locale: Locale,
  ): Promise<NotFoundPortfolio | null> {
    try {
      const [, , username = ''] = request.path.split('/');
      return await this.pages.findNotFoundPortfolio(
        decodeURIComponent(username),
        locale,
      );
    } catch (error) {
      this.logger.error(
        `The portfolio of a missing page could not be loaded: ${errorReason(error)}`,
      );
      this.tracker.captureUnexpected(error, transactionOf(request));
      return null;
    }
  }

  private statusOf(exception: unknown): number {
    if (NOT_FOUND_EXCEPTIONS.some((type) => exception instanceof type)) {
      return 404;
    }
    return exception instanceof HttpException ? exception.getStatus() : 500;
  }
}
