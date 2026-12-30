import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import path from 'node:path';
import { configureApp } from '../../src/app.setup.js';
import {
  RATE_LIMITS,
  type RateLimits,
} from '../../src/common/rate-limits/rate-limits.js';
import type { Origins } from '../../src/origins/origins.interface.js';
import { FAKE_WORKERS_AI } from './fake-workers-ai.js';

export const FIXTURE_TEMPLATES = path.resolve(
  import.meta.dirname,
  '../fixtures/templates',
);

interface TestAppOptions {
  templatesRoot?: string;
  origins?: Partial<Origins>;
  trustProxyHops?: number;
  rateLimits?: Partial<RateLimits>;
  examplePortfolio?: string;
  registration?: string;
  bugsinkDsn?: string;
  workersAi?: boolean;
  legal?: Partial<
    Record<'publisher' | 'contactEmail' | 'host' | 'networkProvider', string>
  >;
}

export async function createTestApp({
  templatesRoot,
  origins,
  trustProxyHops = 0,
  rateLimits,
  examplePortfolio = '',
  registration = '',
  bugsinkDsn = '',
  workersAi = false,
  legal = {},
}: TestAppOptions = {}): Promise<NestExpressApplication> {
  const { AppModule } = await import('../../src/app.module.js');
  const builder = Test.createTestingModule({ imports: [AppModule] });
  builder
    .overrideProvider('RateLimits')
    .useValue({ ...RATE_LIMITS, ...rateLimits });
  if (templatesRoot) {
    builder.overrideProvider('TemplatesRoot').useValue(templatesRoot);
  }
  if (origins) {
    builder.overrideProvider('Origins').useValue({
      appName: 'Example',
      isProduction: false,
      app: new URL('http://app.localhost:5173'),
      site: new URL('http://localhost:3000'),
      projects: new URL('http://projects.localhost:3000'),
      ...origins,
    } satisfies Origins);
  }
  const module = await builder.compile();
  module.get(ConfigService).set('TRUST_PROXY_HOPS', String(trustProxyHops));
  module.get(ConfigService).set('EXAMPLE_PORTFOLIO', examplePortfolio);
  module.get(ConfigService).set('REGISTRATION', registration);
  module.get(ConfigService).set('BUGSINK_DSN', bugsinkDsn);
  for (const [key, value] of Object.entries(FAKE_WORKERS_AI)) {
    module.get(ConfigService).set(key, workersAi ? value : '');
  }
  const {
    publisher = '',
    contactEmail = '',
    host = '',
    networkProvider = '',
  } = legal;
  module.get(ConfigService).set('LEGAL_PUBLISHER', publisher);
  module.get(ConfigService).set('LEGAL_CONTACT_EMAIL', contactEmail);
  module.get(ConfigService).set('LEGAL_HOST', host);
  module.get(ConfigService).set('LEGAL_NETWORK_PROVIDER', networkProvider);
  const app = module.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}
