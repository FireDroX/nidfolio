import { RequestMethod, ShutdownSignal } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { MAX_UPLOAD_MS } from './common/uploads/file-receiver.js';
import { PROJECTS_ROUTE, SITE_ROUTE } from './common/variables.global.js';
import { ErrorTrackerService } from './monitoring/services/error-tracker.service.js';
import { createHostRouter } from './origins/host-router.js';
import type { Origins } from './origins/origins.interface.js';

export function configureApp(app: NestExpressApplication): void {
  app.getHttpServer().requestTimeout = MAX_UPLOAD_MS;
  app.disable('x-powered-by');
  const proxyHops = app.get(ConfigService).get<string>('TRUST_PROXY_HOPS');
  app.set('trust proxy', Number(proxyHops ?? 0));
  app.setGlobalPrefix('api', {
    exclude: [SITE_ROUTE, PROJECTS_ROUTE].flatMap((route) => [
      { path: route, method: RequestMethod.ALL },
      { path: `${route}/*path`, method: RequestMethod.ALL },
    ]),
  });
  app.use(createHostRouter(app.get<Origins>('Origins')));
  app.use(cookieParser());
  app.useGlobalFilters(new HttpExceptionFilter(app.get(ErrorTrackerService)));
  app.enableShutdownHooks([ShutdownSignal.SIGTERM, ShutdownSignal.SIGINT], {
    useProcessExit: true,
  });
}
