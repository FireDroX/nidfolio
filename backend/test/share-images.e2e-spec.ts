import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import sharp from 'sharp';
import request from 'supertest';
import { StorageUnavailableException } from '../src/common/exceptions/storage/storage-unavailable.exception.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { Project } from '../src/projects/entities/project.entity.js';
import type { StorageService } from '../src/storage/services/storage.service.js';
import { createTestApp } from './support/create-test-app.js';
import { picture } from './support/images.js';
import { type DemoContent, openDemoContent } from './support/seed-demos.js';

const SITE = 'http://localhost:3000';
const PORTFOLIO_IMAGE = '/assets/portfolios/demo/share.jpg';
const PROJECT_IMAGE = '/assets/portfolios/demo/projects/paires/share.jpg';

function metaOf(html: string, name: string): string | undefined {
  return new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)">`)
    .exec(html)?.[1]
    .replaceAll('&amp;', '&');
}

describe('share images', () => {
  let app: NestExpressApplication;
  let content: DemoContent;

  function visit(url: string) {
    return request(app.getHttpServer()).get(url).set('Host', 'localhost:3000');
  }

  async function changeDemo(
    changes: Omit<Partial<Portfolio>, 'config' | 'template'> & {
      config?: object;
    },
  ): Promise<void> {
    await content.database.manager.update(
      Portfolio,
      { username: 'demo' },
      changes,
    );
  }

  async function tagsOf(url: string) {
    const { status, text } = await visit(url);
    expect(status).toBe(200);
    return Object.fromEntries(
      [
        'og:image',
        'og:image:type',
        'og:image:width',
        'og:image:height',
        'og:image:alt',
        'twitter:card',
        'twitter:title',
        'twitter:description',
        'twitter:image',
        'twitter:image:alt',
        'og:title',
        'og:description',
      ].map((name) => [name, metaOf(text, name)]),
    );
  }

  const pathOf = (url: string) => url.slice(SITE.length);

  beforeAll(async () => {
    content = await openDemoContent();
    app = await createTestApp({ origins: {} });
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await content.seedAll();
  });

  afterAll(async () => {
    await app.close();
    await content.close();
  });

  it.each([
    ['/demo', PORTFOLIO_IMAGE, '', 'Portfolio de '],
    ['/demo/about', PORTFOLIO_IMAGE, '', 'Portfolio de '],
    ['/demo/projects/paires', PROJECT_IMAGE, '', 'Projet Paires, par '],
    ['/firedrox?lang=en', 'firedrox', 'lang=en&', 'Portfolio of Adrien: '],
    [
      '/firedrox/projects/orbite?lang=en',
      'orbite',
      'lang=en&',
      'Project Orbite, by Adrien',
    ],
    ['/firedrox/projects/orbite', 'orbite', '', 'Projet Orbite, par Adrien'],
  ])('describes the image of %s', async (url, image, query, alt) => {
    const tags = await tagsOf(url);
    const shared = tags['og:image']!;

    expect(tags).toMatchObject({
      'og:image:type': 'image/jpeg',
      'og:image:width': '1200',
      'og:image:height': '630',
      'twitter:card': 'summary_large_image',
      'twitter:image': shared,
      'twitter:title': tags['og:title'],
      'twitter:description': tags['og:description'],
      'twitter:image:alt': tags['og:image:alt'],
    });
    expect(tags['og:image:alt']).toContain(alt);
    expect(shared.startsWith(`${SITE}/assets/portfolios/`)).toBe(true);
    expect(shared).toContain(image);
    expect(shared).toMatch(
      new RegExp(`/share\\.jpg\\?${query}v=[0-9a-f]{16}$`),
    );

    const response = await visit(pathOf(shared));
    expect(response.status).toBe(200);
    expect(response.headers.etag).toBe(
      `"${new URL(shared).searchParams.get('v')}"`,
    );
  });

  it('serves a JPEG of 1200 × 630 that browsers revalidate', async () => {
    for (const url of [PORTFOLIO_IMAGE, PROJECT_IMAGE]) {
      const image = await visit(url);

      expect(image.status).toBe(200);
      expect(image.type).toBe('image/jpeg');
      expect(image.headers['cache-control']).toBe('no-cache');
      expect(image.headers['x-content-type-options']).toBe('nosniff');
      expect(image.headers['content-security-policy']).toContain(
        "default-src 'none'",
      );
      await expect(
        sharp(image.body as Buffer).metadata(),
      ).resolves.toMatchObject({ format: 'jpeg', width: 1200, height: 630 });

      const cached = await visit(url).set('If-None-Match', image.headers.etag);
      expect(cached.status).toBe(304);
      const head = await request(app.getHttpServer())
        .head(url)
        .set('Host', 'localhost:3000');
      expect(head.status).toBe(200);
      expect(head.type).toBe('image/jpeg');
    }
  });

  it('changes the image with the name, the colours and the avatar', async () => {
    const tags = new Set<string>();
    const read = async () => {
      const response = await visit(PORTFOLIO_IMAGE);
      const { headers } = response;
      const version = metaOf((await visit('/demo')).text, 'og:image')!;
      expect(version.endsWith(`v=${headers.etag.slice(1, -1)}`)).toBe(true);
      tags.add(headers.etag);
      return response.body as Buffer;
    };
    const images = [await read()];

    await changeDemo({ displayName: 'Another name' });
    images.push(await read());
    await changeDemo({
      config: { version: 1, mode: 'dark', colors: { dark: { bg: '#123456' } } },
    });
    images.push(await read());
    const key = 'portfolios/0/avatar-other.png';
    await content.storage.upload(key, await picture('png'), 'image/png');
    await changeDemo({ avatarKey: key });
    images.push(await read());

    expect(tags.size).toBe(4);
    for (const [index, image] of images.slice(1).entries()) {
      expect(image.equals(images[index])).toBe(false);
    }
    const stale = await visit(PORTFOLIO_IMAGE).set(
      'If-None-Match',
      [...tags][0],
    );
    expect(stale.status).toBe(200);
  });

  it('answers the same 404 for every image it does not show', async () => {
    const answers: unknown[] = [];
    const collect = async (url: string) => {
      const { status, headers, text } = await visit(url);
      const { date, ...sent } = headers;
      expect(date).toBeDefined();
      answers.push({ status, headers: sent, text });
    };
    const shown = await visit(PORTFOLIO_IMAGE);
    const etag = shown.headers.etag;

    for (const status of ['draft', 'suspended'] as const) {
      await changeDemo({ status });
      await collect(PORTFOLIO_IMAGE);
      await collect(PROJECT_IMAGE);
      expect(
        (await visit(PORTFOLIO_IMAGE).set('If-None-Match', etag)).status,
      ).toBe(404);
    }
    await changeDemo({ status: 'published' });
    await content.database.manager.update(
      Project,
      { slug: 'paires' },
      { published: false },
    );
    await collect(PROJECT_IMAGE);
    await content.seedAll();
    await changeDemo({ config: { version: 1, pages: { projects: false } } });
    await collect(PROJECT_IMAGE);
    await collect('/assets/portfolios/nobody/share.jpg');
    await collect('/assets/portfolios/nobody/projects/paires/share.jpg');
    await collect('/assets/portfolios/demo/projects/unknown/share.jpg');
    await collect('/assets/portfolios/Demo/share.jpg');

    expect(answers).toHaveLength(10);
    expect(answers[0]).toMatchObject({ status: 404 });
    for (const answer of answers) {
      expect(answer).toEqual(answers[0]);
    }
  });

  it('still shows the page when the image cannot be made', async () => {
    const logged = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => {});
    vi.spyOn(
      app.get<StorageService>('StorageService', { strict: false }),
      'openStream',
    ).mockRejectedValue(new StorageUnavailableException());
    await changeDemo({ displayName: 'Storage down' });

    const page = await visit('/demo');
    expect(page.status).toBe(200);
    const shared = metaOf(page.text, 'og:image')!;
    const image = await visit(pathOf(shared));

    expect(image.status).toBe(500);
    expect(image.headers['cache-control']).toBe('no-store');
    expect(image.headers.etag).not.toContain(
      new URL(shared).searchParams.get('v'),
    );
    expect(logged).toHaveBeenCalledWith(
      'A page could not be served: StorageUnavailableException',
    );
    expect((await visit('/demo')).status).toBe(200);

    vi.restoreAllMocks();
    expect((await visit(pathOf(shared))).status).toBe(200);
  });

  it('draws hostile content as text and loads nothing it names', async () => {
    await changeDemo({
      displayName: '<image href="file:///etc/passwd">',
      headline: { fr: '<script>alert(1)</script> &amp;' },
    });

    const page = await visit('/demo');
    expect(page.text).not.toContain('<image href');
    expect(metaOf(page.text, 'og:image:alt')).toContain('&lt;image href=');
    expect((await visit(PORTFOLIO_IMAGE)).status).toBe(200);
  });
});
