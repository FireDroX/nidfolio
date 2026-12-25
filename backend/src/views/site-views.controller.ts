import {
  Controller,
  Headers,
  HttpCode,
  Inject,
  Param,
  Post,
} from '@nestjs/common';
import { ViewRateLimit } from '../common/decorators/view-rate-limit.decorator.js';
import { ForbiddenOriginException } from '../common/exceptions/auth/forbidden-origin.exception.js';
import { SITE_ROUTE, VIEWS_ROUTE } from '../common/variables.global.js';
import type { Origins } from '../origins/origins.interface.js';
import { ViewsService } from './services/views.service.js';

@Controller(`${SITE_ROUTE}/${VIEWS_ROUTE}`)
export class SiteViewsController {
  constructor(
    @Inject('Origins') private readonly origins: Origins,
    private readonly views: ViewsService,
  ) {}

  @Post(':username')
  @HttpCode(204)
  @ViewRateLimit()
  record(
    @Param('username') username: string,
    @Headers('origin') origin: string | undefined,
  ): Promise<void> {
    if (origin !== this.origins.site.origin) {
      throw new ForbiddenOriginException();
    }
    return this.views.record(username);
  }
}
