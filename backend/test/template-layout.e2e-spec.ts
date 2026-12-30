import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import { type Browser, chromium, type Page } from 'playwright-core';
import { FIREDROX_PORTFOLIO } from '../src/database/demo/firedrox.portfolio.js';
import { Link } from '../src/portfolios/entities/link.entity.js';
import { PathStep } from '../src/portfolios/entities/path-step.entity.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { Skill } from '../src/portfolios/entities/skill.entity.js';
import { Project } from '../src/projects/entities/project.entity.js';
import { createTestApp } from './support/create-test-app.js';
import { type DemoContent, openDemoContent } from './support/seed-demos.js';

const TEMPLATES = [
  'signature',
  'minimal',
  'neon',
  'commit',
  'nuage',
  'bureau',
  'arum',
];

const word = (length: number) =>
  'Anticonstitutionnellement'.repeat(20).slice(0, length);
const both = (length: number) => ({ fr: word(length), en: word(length) });

const PAGES = [
  '',
  '/about',
  '/projects',
  '/projects/paires',
  '/contact',
  '/achievements',
];
const WIDTHS = [
  { width: 390, height: 844 },
  { width: 640, height: 400 },
];

const PAST_THE_VIEWPORT = `(() => {
  const width = document.documentElement.clientWidth;
  const ancestors = (element) => {
    const found = [];
    for (let node = element; node && node !== document.body; node = node.parentElement) {
      found.push(node);
    }
    return found;
  };
  const scrolls = (element) => /auto|scroll/.test(getComputedStyle(element).overflowX);
  const truncates = (element) => getComputedStyle(element).textOverflow === 'ellipsis';
  const beyond = (rect) => rect.width > 1 && rect.right > width + 1;
  const found = [];
  for (const element of document.body.querySelectorAll('*')) {
    if (!element.checkVisibility({ visibilityProperty: true }) || ancestors(element).some(scrolls)) {
      continue;
    }
    const texts = [...element.childNodes].filter((node) => node.nodeType === 3);
    const rects = [element.getBoundingClientRect()];
    if (!ancestors(element).some(truncates)) {
      for (const text of texts) {
        const range = document.createRange();
        range.selectNodeContents(text);
        rects.push(...range.getClientRects());
      }
    }
    if (rects.some(beyond)) {
      found.push(element.tagName + '.' + element.className);
    }
  }
  if (document.documentElement.scrollWidth > width) {
    found.push('document ' + document.documentElement.scrollWidth);
  }
  return found;
})()`;

const MOVING = `(() => {
  const seconds = (list) => Math.max(...list.split(',').map(parseFloat));
  const found = document.getAnimations()
    .filter((animation) => animation.playState === 'running' && animation.effect.getTiming().duration > 10)
    .map((animation) => 'running ' + animation.effect.target.className);
  for (const element of document.querySelectorAll('*')) {
    for (const pseudo of [null, '::before', '::after']) {
      const style = getComputedStyle(element, pseudo);
      const animated = style.animationName !== 'none' && seconds(style.animationDuration) > 0.01;
      if (animated || seconds(style.transitionDuration) > 0.01) {
        found.push(element.tagName + '.' + element.className + (pseudo ?? ''));
      }
    }
  }
  return found;
})()`;

const CARD_MISSES = `(() => {
  const projectLink = 'a[href*="/projects/"]';
  const cards = [...document.querySelectorAll('main li')].filter((item) => item.querySelector(projectLink));
  const misses = [];
  for (const card of cards) {
    const href = card.querySelector(projectLink).getAttribute('href');
    for (const part of card.querySelectorAll('img, h2, h3, p, strong, time, dd')) {
      if (!part.checkVisibility()) {
        continue;
      }
      part.scrollIntoView({ block: 'center', behavior: 'instant' });
      const box = part.getClientRects()[0];
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      if (hit?.closest('a')?.getAttribute('href') !== href) {
        misses.push(href + ' ' + part.tagName);
      }
    }
  }
  return { cards: cards.length > 0, misses };
})()`;

const UNLOCK = `window.dispatchEvent(new CustomEvent('portfolio:achievement', {
  detail: { key: 'konami-code', emoji: '🎮', name: 'Konami Code', description: 'Up, up, down, down.', unlocked: 1, total: 16 },
}))`;

const TOAST = `(() => {
  const toast = document.querySelector('.pl-toast');
  const part = (name) => toast.querySelector('.pl-toast__' + name);
  const style = (name) => getComputedStyle(part(name));
  return {
    locked: style('locked').display,
    lockedHidden: part('locked').getAttribute('aria-hidden'),
    visible: ['emoji', 'label', 'name', 'text', 'count'].every((name) =>
      part(name).checkVisibility({ opacityProperty: true, visibilityProperty: true })),
    opacity: getComputedStyle(toast).opacity,
    turned: !['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(style('flip').transform),
    box: [style('unlocked').padding, style('unlocked').borderTopWidth, style('unlocked').boxShadow !== 'none'],
  };
})()`;

const ANIMATIONS = `document.querySelector('.pl-toast')
  .getAnimations({ subtree: true })
  .map((animation) => animation.animationName)
  .sort()`;

const SETTLE = `document.querySelector('.pl-toast')
  .getAnimations({ subtree: true })
  .forEach((animation) => {
    animation.pause();
    animation.currentTime = 2500;
  })`;

const SETTLE_PAGE = `document.getAnimations()
  .filter((animation) => animation.timeline === document.timeline && !animation.effect.target.closest('.pl-toast'))
  .forEach((animation) => {
    if (animation.effect.getComputedTiming().endTime === Infinity) {
      animation.cancel();
    } else {
      animation.finish();
    }
  })`;

const COUNT_SHIFTS = `
  window.shift = 0;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      window.shift += entry.value;
    }
  }).observe({ type: 'layout-shift', buffered: true });
`;

describe('template layout in Chrome', () => {
  let content: DemoContent;
  let app: NestExpressApplication;
  let server: Server;
  let browser: Browser;
  let site: string;

  async function open(
    viewport = WIDTHS[0],
    reducedMotion: 'reduce' | 'no-preference' = 'reduce',
  ): Promise<Page> {
    return browser.newPage({ viewport, reducedMotion });
  }

  async function visit(page: Page, path: string): Promise<void> {
    const response = await page.goto(`${site}${path}`);
    expect(response?.status(), path).toBe(200);
  }

  async function notify(
    page: Page,
    template: string,
    prepare?: string,
  ): Promise<string[]> {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') {
        errors.push(message.text());
      }
    });
    await page.route(/\/hero-effect\.js/, (route) =>
      route.fulfill({ contentType: 'text/javascript', body: '' }),
    );
    await page.clock.install();
    await visit(page, `/firedrox?template=${template}`);
    if (prepare) {
      await page.evaluate(prepare);
    }
    await page.clock.runFor(3000);
    await page.evaluate(UNLOCK);
    await page.locator('.pl-toast').waitFor();
    return errors;
  }

  async function stuff(): Promise<void> {
    const { manager } = content.database;
    const { id: portfolioId } = await manager.findOneByOrFail(Portfolio, {
      username: 'demo',
    });
    await manager.update(Portfolio, portfolioId, {
      displayName: word(80),
      headline: both(160),
      bio: both(600),
      about: both(2000),
      location: word(80),
      contactEmail: `${word(64)}@${word(60)}.example.org`,
      config: { version: 1, achievements: true },
    });
    for (const entity of [Link, PathStep, Skill]) {
      await manager.delete(entity, { portfolioId });
    }
    const many = Array.from({ length: 10 }, (_, position) => position);
    await manager.insert(
      Link,
      many.map((position) => ({
        portfolioId,
        position,
        kind: 'other' as const,
        label: word(60),
        url: `https://example.org/${position}/${word(300)}`,
      })),
    );
    await manager.insert(
      PathStep,
      many.map((position) => ({
        portfolioId,
        position,
        kind: 'education' as const,
        title: both(120),
        place: word(120),
        startedOn: '2026-09-01',
        endedOn: null,
        description: both(400),
        stack: [word(40), word(40)],
      })),
    );
    await manager.insert(
      Skill,
      many.map((position) => ({
        portfolioId,
        position,
        category: word(40),
        name: `${word(28)}${position}`,
      })),
    );
    await manager.update(
      Project,
      { portfolioId },
      {
        name: word(100),
        description: both(400),
        stack: Array.from({ length: 20 }, () => word(40)),
        contributors: [word(70), word(70)],
        repoUrl: `https://github.com/example/${word(100)}`,
      },
    );
  }

  beforeAll(async () => {
    let handle = (_request: IncomingMessage, response: ServerResponse) => {
      response.writeHead(503).end();
    };
    server = createServer((request, response) => handle(request, response));
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;
    site = `http://localhost:${port}`;
    content = await openDemoContent();
    await stuff();
    app = await createTestApp({
      origins: {
        site: new URL(site),
        projects: new URL(`http://projects.localhost:${port}`),
      },
    });
    handle = app.getHttpAdapter().getInstance() as typeof handle;
  }, 120_000);

  beforeEach(async () => {
    try {
      browser = await chromium.launch({ channel: 'chrome', headless: true });
    } catch (cause) {
      throw new Error(
        'This suite needs Google Chrome installed on the machine (Playwright channel "chrome")',
        { cause },
      );
    }
  });

  afterEach(async () => {
    await browser?.close();
  });

  afterAll(async () => {
    server?.closeAllConnections();
    server?.close();
    await app?.close();
    await content?.close();
  });

  it.each(TEMPLATES)(
    'keeps %s inside the screen and still with very long content',
    async (template) => {
      const page = await open();
      for (const viewport of WIDTHS) {
        await page.setViewportSize(viewport);
        for (const path of PAGES) {
          const where = `${path} at ${viewport.width}px`;
          await visit(page, `/demo${path}?template=${template}`);
          await page.evaluate('document.fonts.ready');
          expect(await page.evaluate(PAST_THE_VIEWPORT), where).toEqual([]);
          expect(await page.evaluate(MOVING), where).toEqual([]);
        }
      }
    },
    60_000,
  );

  it.each(TEMPLATES)(
    'shows the notification of %s still with reduced motion',
    async (template) => {
      const page = await open();
      const errors = await notify(page, template);
      expect(await page.evaluate(MOVING)).toEqual([]);
      expect(await page.evaluate(TOAST)).toMatchObject({
        locked: 'none',
        visible: true,
        opacity: '1',
        turned: false,
      });
      expect(await page.evaluate(PAST_THE_VIEWPORT)).toEqual([]);
      expect(errors).toEqual([]);
    },
  );

  it.each([
    {
      template: 'signature',
      locked: 'flex',
      animations: [
        'pl-toast',
        'signature-toast-flip',
        'signature-toast-sticker',
      ],
    },
    { template: 'minimal', locked: 'none', animations: ['pl-toast'] },
    {
      template: 'neon',
      locked: 'flex',
      animations: ['neon-boot', 'neon-crack', 'pl-toast'],
    },
    {
      template: 'commit',
      locked: 'flex',
      animations: ['commit-print', 'commit-running', 'pl-toast'],
    },
    {
      template: 'nuage',
      locked: 'flex',
      animations: ['nuage-away', 'nuage-bob', 'nuage-rise', 'pl-toast'],
    },
    {
      template: 'bureau',
      locked: 'flex',
      animations: ['bureau-away', 'bureau-open', 'bureau-wiggle', 'pl-toast'],
    },
    {
      template: 'arum',
      locked: 'none',
      animations: ['arum-bud', 'pl-toast'],
    },
  ])(
    'animates the notification of $template, then shows what was unlocked',
    async ({ template, locked, animations }) => {
      const page = await open(WIDTHS[0], 'no-preference');
      const errors = await notify(page, template);
      expect(await page.evaluate(ANIMATIONS)).toEqual(animations);
      await page.evaluate(SETTLE);
      await page.evaluate(SETTLE_PAGE);
      expect(await page.evaluate(TOAST)).toMatchObject({
        locked,
        lockedHidden: 'true',
        visible: true,
        opacity: '1',
        turned: false,
      });
      expect(await page.evaluate(PAST_THE_VIEWPORT)).toEqual([]);
      expect(errors).toEqual([]);
    },
  );

  it('keeps the default notification without the styles of a template', async () => {
    const page = await open(WIDTHS[0], 'no-preference');
    const errors = await notify(
      page,
      'signature',
      `document.querySelector('link[href*="/style.css"]').disabled = true`,
    );
    expect(await page.evaluate(ANIMATIONS)).toEqual(['pl-toast']);
    await page.evaluate(SETTLE);
    expect(await page.evaluate(TOAST)).toMatchObject({
      locked: 'none',
      visible: true,
      box: ['12px 14px', '1px', true],
    });
    expect(errors).toEqual([]);
  });

  it('keeps the focus in the open menu of signature', async () => {
    const page = await open();
    await visit(page, '/demo?template=signature');
    const onToggle = 'document.activeElement.matches(".nav__toggle")';
    for (let tab = 0; tab < 5 && !(await page.evaluate(onToggle)); tab += 1) {
      await page.keyboard.press('Tab');
    }
    expect(await page.evaluate(onToggle)).toBe(true);
    await page.keyboard.press('Enter');

    const stops: string[] = [];
    for (let tab = 0; tab < 20; tab += 1) {
      await page.keyboard.press('Tab');
      stops.push(
        await page.evaluate<string>(
          'document.activeElement.closest("main, footer, .skip-link") ? "behind" : document.activeElement.className',
        ),
      );
    }
    expect(stops).toContain('nav__link');
    expect(stops).not.toContain('behind');
  });

  it('shows no empty box of facts on a phone', async () => {
    const { manager } = content.database;
    const { id: portfolioId } = await manager.findOneByOrFail(Portfolio, {
      username: 'firedrox',
    });
    const page = await open();
    const facts = async () => {
      await visit(page, '/firedrox?template=signature');
      return page.evaluate<{ shown: boolean; filled: boolean }>(`(() => {
        const list = document.querySelector('.hero__facts');
        return {
          shown: list.checkVisibility(),
          filled: [...list.children].some((fact) => fact.checkVisibility()),
        };
      })()`);
    };

    expect(await facts()).toEqual({ shown: true, filled: true });
    await manager.update(Portfolio, portfolioId, {
      location: null,
      lookingFor: null,
    });
    expect(await facts()).toEqual({ shown: false, filled: false });
    await content.seeder.seed(FIREDROX_PORTFOLIO);
    for (const entity of [PathStep, Skill]) {
      await manager.delete(entity, { portfolioId });
    }
    expect(await facts()).toEqual({ shown: false, filled: false });
    await content.seeder.seed(FIREDROX_PORTFOLIO);
  });

  it.each(TEMPLATES)(
    'opens a project from anywhere on its card in %s',
    async (template) => {
      const page = await open({ width: 1280, height: 800 });
      for (const path of ['', '/projects']) {
        await visit(page, `/firedrox${path}?template=${template}`);
        await page.evaluate('document.fonts.ready');
        expect(await page.evaluate(CARD_MISSES), path).toEqual({
          cards: true,
          misses: [],
        });
      }
    },
  );

  it.each(TEMPLATES)(
    'reserves the room of a project picture in %s',
    async (template) => {
      const page = await open(WIDTHS[0], 'no-preference');
      await page.addInitScript({ content: COUNT_SHIFTS });
      await page.route('**/image?*', async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 500));
        await route.continue();
      });
      await visit(page, `/firedrox/projects/nestwiki?template=${template}`);
      await page.waitForFunction(
        '[...document.images].some((image) => image.complete && image.naturalWidth > 0)',
      );
      await page.waitForTimeout(200);
      expect(await page.evaluate('window.shift')).toBeLessThan(0.01);
    },
  );
});
