import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import { type Browser, chromium, type Page } from 'playwright-core';
import request from 'supertest';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { Project } from '../src/projects/entities/project.entity.js';
import { Template } from '../src/templates/entities/template.entity.js';
import { createTestApp } from './support/create-test-app.js';
import { type DemoContent, openDemoContent } from './support/seed-demos.js';

const PLAY = '/firedrox/projects/orbite/play';
const PAGE = '/firedrox/projects/orbite';
const SIZES = [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
];
const word = (length: number) =>
  'Anticonstitutionnellement'.repeat(20).slice(0, length);

const LAYOUT = `(() => {
  const box = (element) => element.getBoundingClientRect();
  const root = document.documentElement;
  const banner = box(document.querySelector('.pl-play header'));
  const frame = box(document.querySelector('.pl-play iframe'));
  const controls = [...document.querySelectorAll('.pl-play header a, .pl-play header button')];
  return {
    scrolls: [root.scrollWidth > innerWidth, root.scrollHeight > innerHeight],
    banner: [banner.left, banner.top, banner.width, banner.height],
    frame: [frame.left, frame.top, frame.width, frame.height],
    outside: controls.filter((control) => {
      const { left, right, top, bottom } = box(control);
      return left < 0 || top < 0 || right > innerWidth || bottom > banner.bottom;
    }).map((control) => control.outerHTML),
    smallest: Math.min(...controls.flatMap((control) => [box(control).width, box(control).height])),
  };
})()`;

const FOCUSED = `(() => {
  const element = document.activeElement;
  return element.getAttribute('data-pl-action') ?? element.className;
})()`;

describe('full page of a playable project', () => {
  let content: DemoContent;
  let app: NestExpressApplication;
  let server: Server;
  let browser: Browser | undefined;
  let host: string;
  let site: string;

  function visit(url: string): request.Test {
    return request(app.getHttpServer()).get(url).set('Host', host);
  }

  async function read(url: string): Promise<string> {
    return (await visit(url).expect(200)).text;
  }

  function meta(html: string, pattern: RegExp): string[] {
    return [...html.matchAll(pattern)].map(([, value]) => value);
  }

  const portfolio = (changes: object) =>
    content.database.manager.update(
      Portfolio,
      { username: 'firedrox' },
      changes,
    );

  const project = (changes: object) =>
    content.database.manager.update(Project, { slug: 'orbite' }, changes);

  async function open(
    options: Parameters<Browser['newContext']>[0] = {},
  ): Promise<Page> {
    try {
      browser ??= await chromium.launch({ channel: 'chrome', headless: true });
    } catch (cause) {
      throw new Error(
        'This suite needs Google Chrome installed on the machine (Playwright channel "chrome")',
        { cause },
      );
    }
    const context = await browser.newContext(options);
    return context.newPage();
  }

  beforeAll(async () => {
    let handle = (_request: IncomingMessage, response: ServerResponse) => {
      response.writeHead(503).end();
    };
    server = createServer((incoming, response) => handle(incoming, response));
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;
    host = `localhost:${port}`;
    site = `http://${host}`;
    content = await openDemoContent();
    app = await createTestApp({
      origins: {
        site: new URL(site),
        projects: new URL(`http://projects.localhost:${port}`),
      },
    });
    handle = app.getHttpAdapter().getInstance() as typeof handle;
  }, 120_000);

  afterEach(async () => {
    await browser?.close();
    browser = undefined;
    await content.seedAll();
  });

  afterAll(async () => {
    server?.closeAllConnections();
    server?.close();
    await app?.close();
    await content?.close();
  });

  it.each([
    ['fr', '', 'Portfolio de Adrien', 'Signaler', 'Signaler ce projet'],
    ['en', '?lang=en', 'Adrien’s portfolio', 'Report', 'Report this project'],
  ])(
    'has the banner, title and sharing tags of the project (%s)',
    async (locale, query, label, report, name) => {
      const answer = await visit(`${PLAY}${query}`).expect(200);
      const html = answer.text;
      const projectPage = await read(`${PAGE}${query}`);

      expect(answer.headers['content-language']).toBe(locale);
      expect(html).toContain(`<html lang="${locale}">`);
      for (const pattern of [
        /<title>([^<]*)<\/title>/g,
        /<link rel="canonical" href="([^"]*)">/g,
        /<meta (?:name="description"|property="og:(?:title|description|image)") content="([^"]*)">/g,
        /<a class="pl-report" href="([^"]*)"/g,
      ]) {
        expect(meta(html, pattern), String(pattern)).toEqual(
          meta(projectPage, pattern),
        );
      }
      expect(meta(html, /<link rel="canonical" href="([^"]*)">/g)).toEqual([
        `${site}${PAGE}${query}`,
      ]);
      expect(meta(html, /property="og:url" content="([^"]*)"/g)).toEqual([
        `${site}${PLAY}${query}`,
      ]);
      expect(html).not.toMatch(/hreflang|name="robots"/);
      const [image] = meta(html, /property="og:image" content="([^"]*)"/g);
      const picture = await visit(
        image.slice(site.length).replaceAll('&amp;', '&'),
      );
      expect(picture.status).toBe(200);
      expect(picture.type).toBe('image/jpeg');

      expect(html).toContain('<h1 title="Orbite">Orbite</h1>');
      expect(html).toContain(`href="/firedrox${query}">`);
      expect(html).toContain(`<span>${label}</span></a>`);
      expect(html).toContain(
        `rel="nofollow" aria-label="${name}">${report}</a>`,
      );
      expect(html).toContain('<noscript><p>');
      expect(html).not.toMatch(/achievement/);
      expect(html).toContain('/assets/platform/views.js');
      expect(answer.headers['content-security-policy']).not.toContain('nonce');
      expect(projectPage).toContain(`<a href="${PLAY}${query}" data-pl-link>`);
      expect(projectPage).toContain('data-pl-action="copy"');
    },
  );

  it('is the same for every template', async () => {
    const templates = await content.database.manager.find(Template);
    expect(templates.length).toBeGreaterThan(1);
    const pages = new Set<string>();
    for (const { id, slug } of templates) {
      await portfolio({ templateId: id });
      expect(await read(PAGE), slug).toContain(
        `<a href="${PLAY}" data-pl-link>Ouvrir en pleine page</a>`,
      );
      pages.add((await read(PLAY)).replace(/v=[0-9a-f]{16}\b/g, 'v='));
    }
    expect(pages.size).toBe(1);
  });

  it.each([
    [
      'a project without files',
      '/firedrox/projects/nestwiki/play',
      () => Promise.resolve(),
    ],
    [
      'an unknown project',
      '/firedrox/projects/nothing/play',
      () => Promise.resolve(),
    ],
    ['a draft', PLAY, () => portfolio({ status: 'draft' })],
    ['a suspended portfolio', PLAY, () => portfolio({ status: 'suspended' })],
    ['a hidden project', PLAY, () => project({ published: false })],
    [
      'a deleted project',
      PLAY,
      () => content.database.manager.delete(Project, { slug: 'orbite' }),
    ],
    [
      'a hidden projects page',
      PLAY,
      () => portfolio({ config: { version: 1, pages: { projects: false } } }),
    ],
  ])('does not exist for %s', async (_name, url, change) => {
    await change();
    const answer = await visit(url);
    expect(answer.status).toBe(404);
    expect(answer.text).not.toContain('<iframe');
  });

  it.each(SIZES)(
    'fills the room under its banner at $width × $height, with very long names',
    async (viewport) => {
      await portfolio({ displayName: word(80) });
      await project({ name: word(100) });
      const page = await open({ viewport });
      await page.goto(`${site}${PLAY}`);
      await page.waitForSelector('[data-pl-actions]:not([hidden])');
      await page.evaluate('document.fonts.ready');
      const { width, height } = viewport;
      const layout = await page.evaluate<{ smallest: number }>(LAYOUT);

      expect(layout).toMatchObject({
        scrolls: [false, false],
        banner: [0, 0, width, 48],
        frame: [0, 48, width, height - 48],
        outside: [],
      });
      if (width < 640) {
        expect(layout.smallest).toBeGreaterThanOrEqual(44);
      }
      expect(
        await page
          .getByRole('link', { name: `Portfolio de ${word(80)}` })
          .count(),
      ).toBe(1);

      const stops: string[] = [];
      for (let tab = 0; tab < 4; tab += 1) {
        await page.keyboard.press('Tab');
        stops.push(await page.evaluate<string>(FOCUSED));
      }
      expect(stops).toEqual([
        'pl-play__portfolio',
        'reload',
        'fullscreen',
        'pl-report',
      ]);
      await page.keyboard.press('Tab');
      await expect
        .poll(() => page.evaluate('document.activeElement.tagName'), {
          timeout: 10_000,
        })
        .toBe('IFRAME');
    },
    60_000,
  );

  it('explains that it needs JavaScript, and keeps the way back', async () => {
    const page = await open({ javaScriptEnabled: false });
    await page.goto(`${site}${PLAY}`);
    const message = page.locator('noscript p');
    expect(await message.isVisible()).toBe(true);
    expect(await message.textContent()).toContain('besoin de JavaScript');
    expect(await page.locator('iframe').isVisible()).toBe(false);
    expect(await page.locator('[data-pl-actions]').isVisible()).toBe(false);
    await page.getByRole('link', { name: 'Portfolio de Adrien' }).click();
    await page.waitForURL(`${site}/firedrox`);
  }, 60_000);

  it('copies the absolute address of the full page from the project page', async () => {
    const page = await open({
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    await page.goto(`${site}${PAGE}`);
    await page.getByRole('button', { name: 'Copier le lien' }).click();
    await page.getByRole('status').getByText('Lien copié').waitFor();
    expect(await page.evaluate('navigator.clipboard.readText()')).toBe(
      `${site}${PLAY}`,
    );
  }, 60_000);
});
