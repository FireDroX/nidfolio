import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PLATFORM_ROOT, TEMPLATES_ROOT } from '../../common/paths.js';
import type { Origins } from '../../origins/origins.interface.js';
import type { SiteContext } from '../interfaces/site-context.interface.js';
import { MESSAGES } from '../messages/messages.js';
import { TEMPLATE_MESSAGE_KEYS } from '../messages/messages.interface.js';
import { LiquidRendererService } from '../services/liquid-renderer.service.js';
import { SiteAssetsService } from '../services/site-assets.service.js';
import {
  ACHIEVEMENT_EMOJIS,
  ACHIEVEMENT_KEYS,
  type AchievementKey,
} from './achievement-catalog.js';

interface TestElement {
  textContent: string;
  classList: { contains: (name: string) => boolean };
  getAttribute: (name: string) => string | null;
  querySelector: (selector: string) => TestElement | null;
  remove: () => void;
}

interface TestWindow {
  document: {
    querySelector: (selector: string) => TestElement;
    querySelectorAll: (selector: string) => ArrayLike<TestElement>;
  };
  Event: new (type: string) => object;
  dispatchEvent: (event: object) => boolean;
}

interface JsdomModule {
  JSDOM: new (html: string, options: { url: string }) => { window: TestWindow };
}

interface PageScript {
  startAchievementsPage: (window: TestWindow, data: object) => void;
}

const { JSDOM } = createRequire(import.meta.url)('jsdom') as JsdomModule;
const SCRIPT = pathToFileURL(
  path.join(PLATFORM_ROOT, 'public/achievements-page.js'),
).href;
const STORAGE_KEY = 'pl-achievements:firedrox';
const ORIGINS = { appName: 'Example', isProduction: false } as Origins;
const TEXTS = MESSAGES.en;

const items = ACHIEVEMENT_KEYS.map((key) => ({
  key,
  emoji: ACHIEVEMENT_EMOJIS[key],
  name: TEXTS.achievements[key].name,
  description: `description of ${key}`,
}));
const cards = items
  .filter(({ key }) => key !== 'cheater')
  .map(({ key, emoji, name }) => ({
    key,
    emoji,
    name,
    hint: `hint of ${key}`,
  }));

let script: PageScript;
let html: string;

beforeAll(async () => {
  script = (await import(SCRIPT)) as PageScript;
  const renderer = new LiquidRendererService(
    ORIGINS,
    TEMPLATES_ROOT,
    new SiteAssetsService(ORIGINS, TEMPLATES_ROOT),
  );
  const context = {
    base_url: '/firedrox',
    locale: 'en',
    locales: [],
    t: {
      ...Object.fromEntries(
        TEMPLATE_MESSAGE_KEYS.map((key) => [key, TEXTS[key]]),
      ),
    },
    nav: [{ key: 'home', url: '/firedrox', label: 'Home', current: false }],
    page: {
      key: 'achievements',
      title: 't',
      description: 'd',
      canonical_url: 'u',
      image_url: 'i',
      image_width: 1200,
      image_height: 630,
      image_alt: 'a',
    },
    profile: { name: 'Adrien', headline: 'h' },
    achievements: { total: cards.length, items: cards },
    report: null,
    product: { name: 'Example', url: 'u', label: 'made' },
  } as unknown as SiteContext;
  html = await renderer.renderPage('minimal', context, {
    nonce: 'n',
    theme_css: '',
    theme_colors: [],
    fonts: [],
    achievements: null,
    preview: false,
  });
});

function open(stored: string | null | Error = null) {
  const { window } = new JSDOM(html, {
    url: 'http://site.localhost/firedrox/achievements',
  });
  const values = new Map<string, string>();
  let isBlocked = false;
  const store = (value: string | null) => {
    if (value === null) {
      values.delete(STORAGE_KEY);
    } else {
      values.set(STORAGE_KEY, value);
    }
  };
  if (stored instanceof Error) {
    isBlocked = true;
  } else {
    store(stored);
  }
  Object.defineProperty(window, 'localStorage', {
    get: () => {
      if (isBlocked) {
        throw new Error('storage is blocked');
      }
      return { getItem: (key: string) => values.get(key) ?? null };
    },
  });
  const start = () =>
    script.startAchievementsPage(window, { portfolio: 'firedrox', items });

  const card = (key: AchievementKey) =>
    window.document.querySelector(`[data-pl-achievement="${key}"]`);
  const read = (selector: string) =>
    window.document.querySelector(selector).textContent;
  return {
    window,
    start,
    card,
    keys: () =>
      Array.from(
        window.document.querySelectorAll('[data-pl-achievement]'),
        (element) => element.getAttribute('data-pl-achievement'),
      ),
    text: (key: AchievementKey) =>
      card(key).querySelector('[data-pl-text]')!.textContent,
    state: (key: AchievementKey) =>
      card(key).querySelector('[data-pl-state]')!.textContent,
    isUnlocked: (key: AchievementKey) =>
      card(key).classList.contains('is-unlocked'),
    count: () => `${read('[data-pl-count]')} / ${read('[data-pl-total]')}`,
    status: () => read('[data-pl-status]'),
    bar: () => {
      const bar = window.document.querySelector('progress');
      return [bar.getAttribute('value'), bar.getAttribute('max')];
    },
    save: (unlocked: readonly string[]) => store(JSON.stringify({ unlocked })),
    dispatch: (type: string, properties: object = {}) => {
      const event = new window.Event(type);
      for (const [name, value] of Object.entries(properties)) {
        Object.defineProperty(event, name, { value });
      }
      window.dispatchEvent(event);
    },
  };
}

function stored(unlocked: readonly string[]): string {
  return JSON.stringify({ unlocked });
}

describe('achievements page', () => {
  const total = cards.length;

  it('lists everything locked, with hints only, before its script', () => {
    const page = open();
    expect(page.keys()).toEqual(cards.map(({ key }) => key));
    expect(page.text('konami-code')).toBe('Hint: hint of konami-code');
    expect(page.state('konami-code')).toBe('Locked');
    expect(page.count()).toBe(`0 / ${total}`);
    for (const { key } of cards) {
      expect(html.split('<body>')[1]).not.toContain(`description of ${key}`);
    }
  });

  it('shows the description of what is unlocked, and only that', () => {
    const page = open(stored(['konami-code', 'nerd']));
    page.start();
    expect(page.text('konami-code')).toBe('description of konami-code');
    expect(page.state('konami-code')).toBe('Unlocked');
    expect(page.isUnlocked('konami-code')).toBe(true);
    expect(page.text('explorer')).toBe('Hint: hint of explorer');
    expect(page.isUnlocked('explorer')).toBe(false);
    expect(page.count()).toBe(`2 / ${total}`);
    expect(page.bar()).toEqual(['2', String(total)]);
    expect(page.status()).toBe('Collection in progress');
  });

  it('adds Cheater at its place once unlocked, and counts it', () => {
    const page = open();
    page.start();
    expect(page.keys()).not.toContain('cheater');
    page.save(['cheater']);
    page.dispatch('portfolio:cheater');
    expect(page.keys()).toEqual(ACHIEVEMENT_KEYS);
    expect(page.text('cheater')).toBe('description of cheater');
    expect(page.state('cheater')).toBe('Unlocked');
    expect(page.card('cheater').querySelector('h3')!.textContent).toBe(
      'Cheater',
    );
    expect(
      page.card('cheater').querySelector('[data-pl-emoji]')!.textContent,
    ).toBe('🚫');
    expect(page.count()).toBe(`1 / ${total + 1}`);
    page.save([]);
    page.dispatch('portfolio:achievement');
    expect(page.keys()).not.toContain('cheater');
    expect(page.count()).toBe(`0 / ${total}`);
  });

  it('locks everything again after cheating', () => {
    const page = open(stored(['konami-code']));
    page.start();
    page.save(['cheater']);
    page.dispatch('portfolio:cheater');
    expect(page.isUnlocked('konami-code')).toBe(false);
    expect(page.text('konami-code')).toBe('Hint: hint of konami-code');
    expect(page.state('konami-code')).toBe('Locked');
  });

  it('says when the collection is complete', () => {
    const page = open(stored(cards.map(({ key }) => key)));
    page.start();
    expect(page.count()).toBe(`${total} / ${total}`);
    expect(page.status()).toBe('Collection complete');
  });

  it.each([
    ['storage', { key: STORAGE_KEY }],
    ['storage', { key: null }],
    ['pageshow', { persisted: true }],
    ['portfolio:achievement', {}],
  ])('follows the progress on %s %j', (type, properties) => {
    const page = open();
    page.start();
    page.save(['nerd']);
    page.dispatch(type, properties);
    expect(page.isUnlocked('nerd')).toBe(true);
  });

  it('ignores the storage of another portfolio', () => {
    const page = open();
    page.start();
    page.save(['nerd']);
    page.dispatch('storage', { key: 'pl-achievements:demo' });
    page.dispatch('pageshow', { persisted: false });
    expect(page.isUnlocked('nerd')).toBe(false);
  });

  it.each([
    new Error('blocked'),
    'not json',
    'null',
    '42',
    '{"unlocked":"all"}',
  ])('keeps everything locked with %s', (value) => {
    const page = open(value);
    expect(page.start).not.toThrow();
    expect(page.count()).toBe(`0 / ${total}`);
    expect(page.text('nerd')).toBe('Hint: hint of nerd');
  });

  it.each(['[data-pl-progress]', '[data-pl-achievements]'])(
    'works without %s',
    (selector) => {
      const page = open(stored(['nerd', 'cheater']));
      page.window.document.querySelector(selector).remove();
      expect(page.start).not.toThrow();
    },
  );
});
