import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { createTestApp } from './support/create-test-app.js';
import { type DemoContent, openDemoContent } from './support/seed-demos.js';

const ORIGINS = {
  appName: 'Atelier',
  isProduction: true,
  app: new URL('https://dashboard.atelier.test'),
  site: new URL('https://pages.atelier.test'),
};

describe('framed example of the product home page', () => {
  let app: NestExpressApplication;
  let content: DemoContent;

  function visit(url: string, target = app) {
    return request(target.getHttpServer())
      .get(url)
      .set('Host', ORIGINS.site.host);
  }

  beforeAll(async () => {
    content = await openDemoContent();
    app = await createTestApp({
      origins: ORIGINS,
      examplePortfolio: 'firedrox',
    });
  });

  afterEach(() => content.seedAll());

  afterAll(async () => {
    await app.close();
    await content.close();
  });

  it.each(['', '/about', '/projects', '/projects/orbite', '/contact'])(
    'serves %j in the asked template, even in production',
    async (page) => {
      const { status, headers, text } = await visit(`/_example/commit${page}`);

      expect(status).toBe(200);
      expect(text).toContain('/assets/templates/commit/style.css');
      expect(headers['content-security-policy']).toContain(
        "frame-ancestors 'self'",
      );
      expect(headers['x-robots-tag']).toContain('noindex');
      expect(text).toContain('href="/_example/commit/projects');
      expect(text).not.toContain('href="/firedrox');
      expect(text).not.toContain('template=');
      expect(text).not.toContain('views.js');
      expect(text).not.toContain('/report?');
    },
  );

  it('keeps the public portfolio in the template of its owner', async () => {
    const { headers, text } = await visit('/firedrox?template=commit');
    expect(text).toContain('/assets/templates/signature/style.css');
    expect(headers['content-security-policy']).toContain(
      'frame-ancestors https://dashboard.atelier.test',
    );
  });

  it.each([
    '/_example',
    '/_example/unknown',
    '/_example/commit/unknown',
    '/_example/commit/projects/unknown',
  ])('has nothing at %s', async (url) => {
    expect((await visit(url)).status).toBe(404);
  });

  it('has nothing when no example is configured', async () => {
    const target = await createTestApp({ origins: ORIGINS });
    try {
      expect((await visit('/_example/commit', target)).status).toBe(404);
    } finally {
      await target.close();
    }
  });

  it.each(['draft', 'suspended'] as const)(
    'has nothing when the example is %s',
    async (status) => {
      await content.database.manager.update(
        Portfolio,
        { username: 'firedrox' },
        { status },
      );
      expect((await visit('/_example/commit')).status).toBe(404);
    },
  );
});
