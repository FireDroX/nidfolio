import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PLATFORM_ROOT } from '../../common/paths.js';
import {
  ACHIEVEMENT_EMOJIS,
  ACHIEVEMENT_KEYS,
  type AchievementKey,
} from './achievement-catalog.js';

interface Data {
  portfolio: string;
  page: string;
  project: string | null;
  pages: string[];
  projects: string[];
  first_name: string | null;
  items: {
    key: string;
    emoji: string;
    name: string;
    description: string;
  }[];
}

interface Detail {
  key: AchievementKey;
  emoji: string;
  name: string;
  description: string;
  unlocked: number;
  total: number;
}

interface TestElement {
  click: () => void;
  dispatchEvent: (event: object) => boolean;
}

interface TestWindow {
  document: {
    body: TestElement & { innerHTML: string };
    cookie: string;
    querySelector: (selector: string) => TestElement;
  };
  Date: DateConstructor;
  KeyboardEvent: new (
    type: string,
    init: object,
  ) => { defaultPrevented: boolean };
  CustomEvent: new (type: string) => object;
  addEventListener: (
    type: string,
    listener: (event: { detail: Detail }) => void,
  ) => void;
  dispatchEvent: (event: object) => boolean;
  setInterval: (callback: () => void) => number;
  clearInterval: (id: number) => void;
  matchMedia: (query: string) => object;
  alert: () => void;
}

interface JsdomModule {
  JSDOM: new (html: string, options: { url: string }) => { window: TestWindow };
}

interface AchievementsScript {
  startAchievements: (window: TestWindow, data: Data) => void;
}

const { JSDOM } = createRequire(import.meta.url)('jsdom') as JsdomModule;
const SCRIPT = pathToFileURL(
  path.join(PLATFORM_ROOT, 'public/achievements.js'),
).href;
const STORAGE_KEY = 'pl-achievements:firedrox';
const KONAMI = [
  'ArrowUp',
  'ArrowUp',
  'ArrowDown',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowLeft',
  'ArrowRight',
  'b',
  'a',
];
const BODY = `<p data-pl-copyright><b>©</b> Adrien</p><p id="other">text</p>
<input><textarea></textarea><select><option>a</option></select>
<div contenteditable="true"><span id="editable">x</span></div>`;

function createStorage() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string): string | null => values.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      values.set(key, value);
    },
  };
}

type FakeStorage = ReturnType<typeof createStorage>;

function toData(changes: Partial<Data> = {}): Data {
  return {
    portfolio: 'firedrox',
    page: 'home',
    project: null,
    pages: ['home', 'about', 'projects', 'contact'],
    projects: ['one', 'two', 'three', 'four'],
    first_name: 'adrien',
    items: ACHIEVEMENT_KEYS.map((key) => ({
      key,
      emoji: ACHIEVEMENT_EMOJIS[key],
      name: `name of ${key}`,
      description: `description of ${key}`,
    })),
    ...changes,
  };
}

interface Options {
  data?: Partial<Data>;
  local?: FakeStorage | null;
  session?: FakeStorage | null;
  search?: string;
  day?: number;
  light?: boolean;
}

let script: AchievementsScript;
let local: FakeStorage;

beforeAll(async () => {
  script = (await import(SCRIPT)) as AchievementsScript;
});

beforeEach(() => {
  local = createStorage();
});

function open(options: Options = {}) {
  const {
    data,
    local: localArea = local,
    session = createStorage(),
    search = '',
    day = 1,
    light = false,
  } = options;
  const { window } = new JSDOM(`<body>${BODY}</body>`, {
    url: `http://site.localhost/firedrox${search}`,
  });
  const timers = new Map<number, () => void>();
  const media = { matches: light, listeners: [] as (() => void)[] };
  const events: Detail[] = [];
  let visibility = 'visible';
  let nextTimer = 0;

  for (const [name, area] of [
    ['localStorage', localArea],
    ['sessionStorage', session],
  ] as const) {
    Object.defineProperty(window, name, {
      get: () => {
        if (area === null) {
          throw new Error('storage is blocked');
        }
        return area;
      },
    });
  }
  Object.defineProperty(window.document, 'visibilityState', {
    get: () => visibility,
  });
  window.Date = class extends Date {
    constructor() {
      super(2026, 11, day, 12);
    }
  } as DateConstructor;
  window.setInterval = (callback) => {
    timers.set(++nextTimer, callback);
    return nextTimer;
  };
  window.clearInterval = (id) => {
    timers.delete(id);
  };
  window.matchMedia = () => ({
    get matches() {
      return media.matches;
    },
    addEventListener: (_type: string, listener: () => void) => {
      media.listeners.push(listener);
    },
  });
  window.addEventListener('portfolio:achievement', ({ detail }) => {
    events.push(detail);
  });
  script.startAchievements(window, toData(data));

  const press = (key: string, init: object = {}, selector?: string) => {
    const target = selector
      ? window.document.querySelector(selector)
      : window.document.body;
    const event = new window.KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      ...init,
    });
    target.dispatchEvent(event);
    return event;
  };

  return {
    window,
    events,
    timers,
    press,
    type: (keys: string | string[], init?: object, selector?: string) => {
      for (const key of keys) {
        press(key, init, selector);
      }
    },
    click: (selector: string, times = 1) => {
      for (let count = 0; count < times; count++) {
        window.document.querySelector(selector).click();
      }
    },
    wait: (seconds: number) => {
      for (let second = 0; second < seconds; second++) {
        timers.forEach((tick) => tick());
      }
    },
    hide: (isHidden: boolean) => {
      visibility = isHidden ? 'hidden' : 'visible';
    },
    useLightMode: () => {
      media.matches = true;
      media.listeners.forEach((listener) => listener());
    },
    cheat: () => {
      window.dispatchEvent(new window.CustomEvent('portfolio:cheater'));
    },
    keys: () => events.map(({ key }) => key),
  };
}

function readStored(area = local, key = STORAGE_KEY) {
  return JSON.parse(area.getItem(key) ?? 'null') as {
    unlocked: string[];
    pages: string[];
    projects: string[];
    days: string[];
    visits: number;
  };
}

function store(unlocked: readonly string[]): void {
  local.setItem(STORAGE_KEY, JSON.stringify({ unlocked }));
}

describe('achievement triggers', () => {
  it('unlocks Hidden Page on the achievements page only', () => {
    expect(open().keys()).not.toContain('hidden-page');
    expect(open({ data: { page: 'achievements' } }).keys()).toContain(
      'hidden-page',
    );
  });

  it('unlocks Very Interesting Portfolio after a visible minute', () => {
    const page = open();
    page.wait(30);
    page.hide(true);
    page.wait(100);
    page.hide(false);
    page.wait(29);
    expect(page.events).toEqual([]);
    page.wait(1);
    expect(page.keys()).toEqual(['very-interesting-portfolio']);
    expect(page.timers.size).toBe(0);
    expect(open().timers.size).toBe(0);
  });

  it('adds up the minute across the pages of one visit', () => {
    const session = createStorage();
    open({ session }).wait(40);
    const next = open({ session, data: { page: 'about' } });
    next.wait(19);
    expect(next.keys()).not.toContain('very-interesting-portfolio');
    next.wait(1);
    expect(next.keys()).toContain('very-interesting-portfolio');
  });

  it('does not add up the minute across visits', () => {
    open().wait(40);
    const next = open();
    next.wait(40);
    expect(next.events).toEqual([]);
  });

  it('unlocks Burning Eyes in light mode, at load or later', () => {
    expect(open({ light: true }).keys()).toEqual(['burning-eyes']);
    local = createStorage();
    const page = open();
    expect(page.events).toEqual([]);
    page.useLightMode();
    expect(page.keys()).toEqual(['burning-eyes']);
  });

  it('unlocks Explorer once every visible page is visited', () => {
    open();
    open({ data: { page: 'about' } });
    open({ data: { page: 'project', project: 'one' } });
    expect(open({ data: { page: 'contact' } }).keys()).not.toContain(
      'explorer',
    );
    expect(open({ data: { page: 'projects' } }).keys()).toContain('explorer');
  });

  it('unlocks the copyright one on the third click on it', () => {
    const page = open();
    page.click('#other', 3);
    page.click('[data-pl-copyright] b', 2);
    expect(page.events).toEqual([]);
    page.click('[data-pl-copyright]');
    expect(page.keys()).toEqual(['copyright']);
  });

  it.each([
    [[...'adrien']],
    [[...'xxadrien']],
    [['A', 'd', 'r', 'Shift', 'i', 'é', 'n']],
    [['a', 'd', '-', 'r', ' ', 'i', 'Enter', 'e', 'n']],
  ])('unlocks Thats me when %j is typed', (keys) => {
    const page = open();
    page.type(keys);
    expect(page.keys()).toEqual(['thats-me']);
  });

  it('does not unlock Thats me for an incomplete name', () => {
    const page = open();
    page.type('adrie');
    page.type('xn');
    expect(page.events).toEqual([]);
  });

  it('unlocks Project Hopper on the third different project', () => {
    const project = (slug: string) =>
      open({ data: { page: 'project', project: slug } });
    project('one');
    project('two');
    expect(project('two').events).toEqual([]);
    expect(project('three').keys()).toEqual(['project-hopper']);
    expect(project('four').keys()).toEqual(['the-curator']);
  });

  it('does not count a project that is not published', () => {
    open({ data: { page: 'project', project: 'one' } });
    open({ data: { page: 'project', project: 'two' } });
    open({ data: { page: 'project', project: 'ghost' } });
    expect(readStored().projects).toEqual(['one', 'two']);
    expect(readStored().unlocked).toEqual([]);
  });

  it('unlocks the days ones on the second and third day', () => {
    open({ day: 1 });
    expect(open({ day: 1 }).events).toEqual([]);
    expect(open({ day: 2 }).keys()).toEqual(['back-for-more']);
    expect(open({ day: 5 }).keys()).toEqual(['regular-visitor']);
    open({ day: 9 });
    expect(readStored().days).toHaveLength(3);
  });

  it('unlocks Portfolio Enjoyer on the 42nd visit, not page load', () => {
    for (let visit = 1; visit <= 41; visit++) {
      open();
    }
    const session = createStorage();
    session.setItem(STORAGE_KEY, '{}');
    expect(open({ session }).events).toEqual([]);
    expect(readStored().visits).toBe(41);
    expect(open().keys()).toEqual(['portfolio-enjoyer']);
  });

  it.each([
    ['?utm_source=linkedin', ['recruiter']],
    ['?utm_source=LinkedIn', ['recruiter']],
    ['?utm_source=github', ['nerd']],
    ['?utm_source=GITHUB&lang=en', ['nerd']],
    ['?utm_source=linkedin-ads', []],
    ['?source=github', []],
  ])('reads %s as %j', (search, keys) => {
    expect(open({ search }).keys()).toEqual(keys);
  });

  it('unlocks Konami Code, whatever came before and the letter case', () => {
    const page = open({ data: { first_name: null } });
    page.type(['ArrowUp', 'x', ...KONAMI.slice(0, 8), 'B', 'Shift', 'A']);
    expect(page.keys()).toEqual(['konami-code']);
  });

  it('does not unlock Konami Code with one wrong key', () => {
    const page = open();
    page.type([...KONAMI.slice(0, 9), 'c']);
    page.type([...KONAMI.slice(0, 4), 'x', ...KONAMI.slice(4)]);
    expect(page.events).toEqual([]);
  });

  it('unlocks Lost Page on a 404 only', () => {
    expect(open().keys()).not.toContain('lost-page');
    expect(open({ data: { page: 'not_found' } }).keys()).toEqual(['lost-page']);
    expect(readStored().pages).toEqual(['home']);
  });
});

describe('cheater', () => {
  it('wipes the progress, without alert, and is announced once', () => {
    const session = createStorage();
    const page = open({ session, day: 1 });
    const alert = vi.fn();
    page.window.alert = alert;
    page.type(KONAMI);
    page.wait(50);
    page.cheat();

    expect(readStored()).toEqual({
      unlocked: ['cheater'],
      pages: [],
      projects: [],
      days: [],
      visits: 0,
    });
    expect(JSON.parse(session.getItem(STORAGE_KEY)!)).toEqual({ elapsed: 0 });
    expect(page.events.at(-1)).toMatchObject({
      key: 'cheater',
      unlocked: 1,
      total: 17,
    });
    expect(alert).not.toHaveBeenCalled();

    page.wait(59);
    expect(page.keys()).toEqual(['konami-code', 'cheater']);
    page.cheat();
    page.wait(59);
    expect(page.keys()).toEqual(['konami-code', 'cheater']);
    page.wait(1);
    expect(page.keys()).toEqual([
      'konami-code',
      'cheater',
      'very-interesting-portfolio',
    ]);
  });

  it('restarts the minute after it was unlocked', () => {
    const page = open();
    page.wait(60);
    page.cheat();
    expect(page.timers.size).toBe(1);
  });

  it('is only counted once unlocked', () => {
    const page = open();
    page.type(KONAMI);
    expect(page.events[0]).toEqual({
      key: 'konami-code',
      emoji: '🎮',
      name: 'name of konami-code',
      description: 'description of konami-code',
      unlocked: 1,
      total: 16,
    });
    page.cheat();
    page.click('[data-pl-copyright]', 3);
    expect(page.events.at(-1)).toMatchObject({ unlocked: 2, total: 17 });
  });
});

describe('Achievement Hunter', () => {
  const others = ACHIEVEMENT_KEYS.filter(
    (key) => !['cheater', 'achievement-hunter', 'konami-code'].includes(key),
  );

  it('follows the last achievement, without Cheater', () => {
    store(others);
    const page = open();
    expect(page.events).toEqual([]);
    page.type(KONAMI);
    expect(page.keys()).toEqual(['konami-code', 'achievement-hunter']);
    expect(page.events.at(-1)).toMatchObject({ unlocked: 16, total: 16 });
  });

  it('does not count Cheater as one of the others', () => {
    store([...others.filter((key) => key !== 'nerd'), 'cheater']);
    const page = open();
    page.type(KONAMI);
    expect(page.keys()).toEqual(['konami-code']);
  });

  it('ignores the impossible achievements', () => {
    const impossible = ['burning-eyes', 'explorer', 'the-curator'];
    const items = toData().items.filter(({ key }) => !impossible.includes(key));
    store([
      ...others.filter((key) => !impossible.includes(key)),
      'konami-code',
    ]);
    const page = open({ data: { items }, light: true });
    expect(page.keys()).toEqual(['achievement-hunter']);
    expect(page.events[0]).toMatchObject({ unlocked: 13, total: 13 });
    expect(readStored().unlocked).not.toContain('burning-eyes');
    expect(open().events).toEqual([]);
    expect(readStored().unlocked).toContain('achievement-hunter');
  });

  it('keeps the progress of achievements that became impossible', () => {
    store(['burning-eyes']);
    const items = toData().items.filter(({ key }) => key !== 'burning-eyes');
    const page = open({ data: { items } });
    page.type(KONAMI);
    expect(page.events[0]).toMatchObject({ unlocked: 1, total: 15 });
    expect(readStored().unlocked).toEqual(['burning-eyes', 'konami-code']);
  });
});

describe('progress', () => {
  it('unlocks each achievement once and keeps it after a reload', () => {
    const page = open();
    page.type(KONAMI);
    page.type(KONAMI);
    expect(page.keys()).toEqual(['konami-code']);
    const reloaded = open();
    reloaded.type(KONAMI);
    expect(reloaded.events).toEqual([]);
    expect(readStored().unlocked).toEqual(['konami-code']);
  });

  it('is separate for each portfolio', () => {
    open().type(KONAMI);
    const other = open({ data: { portfolio: 'demo' } });
    other.type(KONAMI);
    expect(other.events[0]).toMatchObject({ unlocked: 1 });
    other.cheat();
    expect(readStored().unlocked).toEqual(['konami-code']);
    expect(readStored(local, 'pl-achievements:demo').unlocked).toEqual([
      'cheater',
    ]);
  });

  it('is not overwritten by another tab', () => {
    const first = open();
    const second = open();
    first.type(KONAMI);
    second.click('[data-pl-copyright]', 3);
    expect(readStored().unlocked).toEqual(['konami-code', 'copyright']);
  });

  it('never unlocks an achievement the page does not offer', () => {
    const page = open({ data: { items: [] }, search: '?utm_source=github' });
    page.type(KONAMI);
    page.cheat();
    expect(page.events).toEqual([]);
    expect(readStored().unlocked).toEqual([]);
  });
});

describe('unusable storage', () => {
  function use(page: ReturnType<typeof open>): void {
    page.type(KONAMI);
    page.type('adrien');
    page.click('[data-pl-copyright]', 3);
    page.useLightMode();
    page.wait(70);
    page.cheat();
  }

  it('is silent when reading it throws', () => {
    const page = open({
      local: null,
      session: null,
      search: '?utm_source=github',
    });
    expect(() => use(page)).not.toThrow();
    expect(page.events).toEqual([]);
  });

  it('is silent when writing it throws', () => {
    const full = createStorage();
    full.setItem = () => {
      throw new Error('quota exceeded');
    };
    const page = open({
      local: full,
      session: full,
      search: '?utm_source=github',
    });
    expect(() => use(page)).not.toThrow();
    expect(page.events).toEqual([]);
  });

  it('still counts the minute when only the session is blocked', () => {
    const page = open({ session: null });
    page.wait(60);
    expect(page.keys()).toEqual(['very-interesting-portfolio']);
    expect(readStored().visits).toBe(0);
  });

  it.each([
    'not json',
    'null',
    '42',
    '"text"',
    '[]',
    '{"unlocked":"all","pages":{},"projects":7,"days":null,"visits":"9"}',
    '{"unlocked":["ghost",3],"pages":["ghost"],"days":["today"],"visits":-4}',
    '{"visits":1e999,"elapsed":1e999}',
    '{"visits":999999999,"elapsed":-5}',
  ])('starts again from %s', (value) => {
    const session = createStorage();
    local.setItem(STORAGE_KEY, value);
    session.setItem(STORAGE_KEY, value);
    const page = open({ session });
    expect(page.events).toEqual([]);
    expect(readStored()).toEqual({
      unlocked: [],
      pages: ['home'],
      projects: [],
      days: ['2026-12-1'],
      visits: 0,
    });
    page.wait(59);
    expect(page.events).toEqual([]);
  });
});

describe('keyboard', () => {
  it.each(['input', 'textarea', 'select', '#editable'])(
    'ignores what is typed in %s',
    (selector) => {
      const page = open();
      page.type(KONAMI, {}, selector);
      page.type('adrien', {}, selector);
      expect(page.events).toEqual([]);
    },
  );

  it.each([
    { ctrlKey: true },
    { metaKey: true },
    { altKey: true },
    { isComposing: true },
    { repeat: true },
  ])('ignores keys with %j', (init) => {
    const page = open();
    page.type(KONAMI, init);
    page.type('adrien', init);
    expect(page.events).toEqual([]);
  });

  it('never prevents the default action', () => {
    const page = open();
    for (const key of KONAMI) {
      expect(page.press(key).defaultPrevented).toBe(false);
    }
  });

  it('leaves no cookie and adds nothing to the page', () => {
    const page = open({ light: true, search: '?utm_source=github' });
    const before = page.window.document.body.innerHTML;
    page.type(KONAMI);
    expect(page.window.document.cookie).toBe('');
    expect(page.window.document.body.innerHTML).toBe(before);
  });
});

describe('start of the script', () => {
  async function load(head: string): Promise<FakeStorage> {
    const { window } = new JSDOM(`<head>${head}</head><body></body>`, {
      url: 'http://site.localhost/firedrox?utm_source=github',
    });
    const area = createStorage();
    Object.defineProperty(window, 'localStorage', { get: () => area });
    window.matchMedia = () => ({
      matches: false,
      addEventListener: () => {},
    });
    window.setInterval = () => 1;
    vi.stubGlobal('window', window);
    vi.stubGlobal('document', window.document);
    vi.resetModules();
    await import(SCRIPT);
    return area;
  }

  afterEach(() => vi.unstubAllGlobals());

  it('happens by itself when the page carries its data', async () => {
    const data = JSON.stringify(toData()).replaceAll("'", '&#39;');
    const area = await load(`<meta name="pl-achievements" content='${data}'>`);
    expect(readStored(area).unlocked).toEqual(['nerd']);
  });

  it.each([
    '',
    '<meta name="pl-achievements" content="not json">',
    '<meta name="pl-achievements" content="null">',
    '<meta name="pl-achievements" content="{&quot;portfolio&quot;:1}">',
  ])('does nothing with %j', async (head) => {
    expect((await load(head)).values.size).toBe(0);
  });
});
