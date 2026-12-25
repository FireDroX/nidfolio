import { Controller, HttpCode, Param, Post } from '@nestjs/common';
import { RateLimit } from '../common/decorators/rate-limit.decorator.js';
import { RequireSiteOrigin } from '../common/decorators/site-origin.decorator.js';
import { SITE_ROUTE, VIEWS_ROUTE } from '../common/variables.global.js';
import { ViewsService } from './services/views.service.js';

@Controller(`${SITE_ROUTE}/${VIEWS_ROUTE}`)
export class SiteViewsController {
  constructor(private readonly views: ViewsService) {}

  @Post(':username')
  @HttpCode(204)
  @RequireSiteOrigin()
  @RateLimit('view')
  record(@Param('username') username: string): Promise<void> {
    return this.views.record(username);
  }
}
