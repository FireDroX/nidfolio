import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { Project } from '../src/projects/entities/project.entity.js';
import { createTestApp } from './support/create-test-app.js';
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

  afterEach(() => content.seedAll());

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
    expect(response.headers['content-security-policy']).toBe(
      'frame-ancestors http://site.localhost:3000',
    );
    expect(response.headers['set-cookie']).toBeUndefined();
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
    expect((await open(game.publicId, '/missing.js')).status).toBe(404);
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

  it('does not serve the portfolios or the API', async () => {
    expect((await open(game.publicId, '/api/health')).status).toBe(404);
    expect((await open(game.publicId, '/firedrox')).status).toBe(404);
  });
});
