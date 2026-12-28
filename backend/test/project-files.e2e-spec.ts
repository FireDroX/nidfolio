import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { PreviewStore } from '../src/previews/services/preview-store.service.js';
import { Project } from '../src/projects/entities/project.entity.js';
import { ProjectsService } from '../src/projects/services/projects.service.js';
import { createTestApp } from './support/create-test-app.js';
import { queryFailure } from './support/query-failure.js';
import { type DemoContent, openDemoContent } from './support/seed-demos.js';

describe('playable projects', () => {
  let app: NestExpressApplication;
  let content: DemoContent;
  let game: Project;
  let link: Project;

  function open(publicId: string, url = '/') {
    return request(app.getHttpServer())
      .get(url)
      .set('Host', `${publicId}.projects.localhost:3000`);
  }

  beforeAll(async () => {
    content = await openDemoContent();
    app = await createTestApp({ origins: {} });
    const projects = content.database.manager.getRepository(Project);
    game = await projects.findOneByOrFail({ slug: 'orbite' });
    link = await projects.findOneByOrFail({ slug: 'homelab' });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    return content.seedAll();
  });

  afterAll(async () => {
    await app.close();
    await content.close();
  });

  it.each([
    ['/', 'text/html; charset=utf-8', '<title>Orbite</title>'],
    ['/index.html', 'text/html; charset=utf-8', '<title>Orbite</title>'],
    ['/style.css', 'text/css; charset=utf-8', '--night'],
  ])('serves %s', async (url, type, text) => {
    const response = await open(game.publicId, url);
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe(type);
    expect(response.text).toContain(text);
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    const origin = `http://${game.publicId}.projects.localhost:3000`;
    expect(response.headers['content-security-policy']).toBe(
      `default-src ${origin} data: blob: 'unsafe-inline' 'unsafe-eval'; object-src 'none'; base-uri ${origin}; form-action ${origin}; frame-ancestors http://localhost:3000; sandbox allow-scripts allow-forms allow-modals allow-pointer-lock`,
    );
    expect(response.headers['permissions-policy']).toContain('camera=()');
    expect(response.headers['access-control-allow-origin']).toBe('*');
    expect(
      response.headers['access-control-allow-credentials'],
    ).toBeUndefined();
    expect(response.headers['x-dns-prefetch-control']).toBe('off');
    expect(response.headers.vary).toBe('Sec-Fetch-Dest');
    expect(response.headers['cache-control']).toBe('no-cache');
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  async function openPreview(): Promise<string> {
    const { userId } = await content.database.manager.findOneByOrFail(
      Portfolio,
      { id: game.portfolioId },
    );
    const store = app.get(PreviewStore);
    const { token } = store.create({
      userId,
      templateSlug: null,
      config: null,
    });
    return store.syncProjects(token, [game.publicId])!.get(game.publicId)!;
  }

  it.each([
    ['a published project', () => Promise.resolve(game.publicId)],
    ['a preview', openPreview],
  ])(
    'sends the connection allowlist of %s only with Sec-Fetch-Dest',
    async (_name, address) => {
      const publicId = await address();
      for (const [url, destination] of [
        ['/', 'iframe'],
        ['/game.js', 'script'],
      ]) {
        const response = await open(publicId, url).set(
          'Sec-Fetch-Dest',
          destination,
        );
        expect(response.status).toBe(200);
        expect(response.headers['connection-allowlist']).toBe(
          '(response-origin)',
        );
        expect(response.headers.vary).toBe('Sec-Fetch-Dest');

        const without = await open(publicId, url);
        expect(without.status).toBe(200);
        expect(without.headers['content-security-policy']).toContain('sandbox');
        expect(without.headers['connection-allowlist']).toBeUndefined();
        expect(without.headers.vary).toBe('Sec-Fetch-Dest');
      }
    },
  );

  it('puts the storage script first in a framed page, without a length', async () => {
    const page = await open(game.publicId).set('Sec-Fetch-Dest', 'iframe');
    expect(page.status).toBe(200);
    expect(page.text).toMatch(
      /^<!doctype html><script data-pl-page="http:\/\/localhost:3000\/firedrox\/projects\/orbite\/play">/i,
    );
    expect(page.text).toContain('<title>Orbite</title>');
    expect(page.headers['content-length']).toBeUndefined();
    expect(page.headers['last-modified']).toBeUndefined();
    expect(page.headers.etag).toMatch(/^"[^"]+-[0-9a-f]{10}"$/);

    const again = await open(game.publicId)
      .set('Sec-Fetch-Dest', 'iframe')
      .set('If-None-Match', page.headers.etag);
    expect(again.status).toBe(304);
    expect(again.headers['content-security-policy']).toContain('sandbox');
    expect(again.headers['access-control-allow-origin']).toBe('*');

    const head = await request(app.getHttpServer())
      .head('/')
      .set('Host', `${game.publicId}.projects.localhost:3000`);
    expect(head.status).toBe(200);
    expect(head.headers['content-length']).toBeUndefined();
    expect(head.headers['content-security-policy']).toContain('sandbox');
    expect(head.headers.etag).toBe(page.headers.etag);
  });

  it('hands a page fetched by the project over untouched', async () => {
    const framed = await open(game.publicId).set('Sec-Fetch-Dest', 'iframe');
    const fetched = await open(game.publicId)
      .set('Sec-Fetch-Dest', 'empty')
      .set('If-None-Match', framed.headers.etag);
    expect(fetched.status).toBe(200);
    expect(fetched.text).not.toContain('pl-storage');
    expect(Number(fetched.headers['content-length'])).toBe(
      Buffer.byteLength(fetched.text),
    );
  });

  it.each(['/', '/game.js', '/missing.js'])(
    'sends a direct visit of %s to the full page',
    async (url) => {
      const response = await open(game.publicId, url).set(
        'Sec-Fetch-Dest',
        'document',
      );
      expect(response.status).toBe(302);
      expect(response.headers.location).toBe(
        'http://localhost:3000/firedrox/projects/orbite/play',
      );
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.headers.vary).toContain('Sec-Fetch-Dest');
    },
  );

  it('answers a preflight the same whether the project exists or not', async () => {
    for (const publicId of [game.publicId, 'aaaaaaaaaaaaaaaa']) {
      const response = await request(app.getHttpServer())
        .options('/data.json')
        .set('Host', `${publicId}.projects.localhost:3000`)
        .set('Origin', 'null')
        .set('Access-Control-Request-Method', 'GET')
        .set('Access-Control-Request-Headers', 'x-game');
      expect(response.status).toBe(204);
      expect(response.headers).toMatchObject({
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET, HEAD',
        'access-control-allow-headers': '*',
        'access-control-max-age': '600',
        vary: 'Sec-Fetch-Dest',
      });
    }
  });

  it.each([
    ['localhost:3000', '/firedrox/projects/orbite'],
    ['localhost:3000', '/assets/platform/project-player.js'],
    ['app.localhost:5173', '/api/health'],
  ])('allows no other origin to read %s%s', async (host, url) => {
    const response = await request(app.getHttpServer())
      .get(url)
      .set('Host', host)
      .set('Origin', 'null');
    expect(response.status).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('never serves the storage script as a site asset', async () => {
    for (const url of [
      '/assets/platform/project-storage.js',
      '/assets/platform/../project/project-storage.js',
      '/assets/platform/..%2Fproject%2Fproject-storage.js',
    ]) {
      const response = await request(app.getHttpServer())
        .get(url)
        .set('Host', 'localhost:3000');
      expect(response.status).toBe(404);
    }
  });

  it('serves scripts with a script type', async () => {
    const { status, headers } = await open(game.publicId, '/game.js');
    expect(status).toBe(200);
    expect(headers['content-type']).toMatch(/javascript/);
  });

  it('answers 304 to a file that has not changed', async () => {
    const { headers } = await open(game.publicId, '/game.js');
    const second = await open(game.publicId, '/game.js').set(
      'If-None-Match',
      headers.etag,
    );
    expect(second.status).toBe(304);
  });

  it('answers 404 to an unknown file, project or project type', async () => {
    const missing = await open(game.publicId, '/missing.js');
    expect(missing.status).toBe(404);
    expect(missing.headers['cache-control']).toBe('no-store');
    expect(missing.headers.vary).toContain('Sec-Fetch-Dest');
    expect((await open('aaaaaaaaaaaaaaaa')).status).toBe(404);
    expect((await open(link.publicId)).status).toBe(404);
  });

  it.each([
    '/../index.html',
    '/..%2Findex.html',
    '/%2e%2e/%2e%2e/index.html',
    '/..%5Cindex.html',
    '/%2Fetc/passwd',
    '/a//b',
    '/%00',
  ])('answers 404 to %s', async (url) => {
    expect((await open(game.publicId, url)).status).toBe(404);
  });

  it('hides every file of an unpublished project', async () => {
    await content.database.manager.update(Project, game.id, {
      published: false,
    });
    for (const url of ['/', '/index.html', '/game.js', '/style.css']) {
      expect((await open(game.publicId, url)).status).toBe(404);
    }
    const direct = await open(game.publicId).set('Sec-Fetch-Dest', 'document');
    expect(direct.status).toBe(404);
  });

  it.each(['draft', 'suspended'] as const)(
    'hides every file when the portfolio is %s',
    async (status) => {
      await content.database.manager.update(
        Portfolio,
        { username: 'firedrox' },
        { status },
      );
      expect((await open(game.publicId)).status).toBe(404);
      expect((await open(game.publicId, '/game.js')).status).toBe(404);
    },
  );

  it.each([
    ['a failed query', queryFailure(), 'ER_NO_SUCH_TABLE'],
    ['an error without a code', new TypeError('private-value'), 'TypeError'],
  ])('logs only the reason of %s', async (_name, failure, reason) => {
    vi.spyOn(
      app.get(ProjectsService),
      'getPublishedFileKey',
    ).mockRejectedValueOnce(failure);
    const log = vi.spyOn(Logger.prototype, 'error').mockReturnValue();
    const { status, headers, text } = await open(game.publicId);
    expect(status).toBe(500);
    expect(headers).toMatchObject({
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy': "default-src 'none'",
      'x-content-type-options': 'nosniff',
      vary: 'Sec-Fetch-Dest',
    });
    expect(text).toBe('Unavailable');
    expect(log.mock.calls).toEqual([
      [`A project file could not be served: ${reason}`],
    ]);
  });

  it('does not serve the portfolios or the API', async () => {
    expect((await open(game.publicId, '/api/health')).status).toBe(404);
    expect((await open(game.publicId, '/firedrox')).status).toBe(404);
  });
});
