import { RequestMethod } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { PROJECTS_ROUTE, SITE_ROUTE } from './common/variables.global.js';
import { createHostRouter } from './origins/host-router.js';
import type { Origins } from './origins/origins.interface.js';

export function configureApp(app: NestExpressApplication): void {
  app.disable('x-powered-by');
  app.setGlobalPrefix('api', {
    exclude: [SITE_ROUTE, PROJECTS_ROUTE].flatMap((route) => [
      { path: route, method: RequestMethod.ALL },
      { path: `${route}/*path`, method: RequestMethod.ALL },
    ]),
  });
  app.use(createHostRouter(app.get<Origins>('Origins')));
  app.useGlobalFilters(new HttpExceptionFilter());
  app.enableShutdownHooks();
}
