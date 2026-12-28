import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PLATFORM_ROOT } from '../../common/paths.js';

interface TestElement {
  textContent: string;
  innerHTML: string;
  tabIndex: number;
  children: ArrayLike<TestElement>;
  getAttribute: (name: string) => string | null;
  querySelector: (selector: string) => TestElement | null;
  querySelectorAll: (selector: string) => ArrayLike<TestElement>;
  focus: () => void;
}

interface TestWindow {
  document: {
    body: TestElement;
    activeElement: TestElement;
    querySelector: (selector: string) => TestElement;
    dispatchEvent: (event: object) => boolean;
  };
  Event: new (type: string) => object;
  CustomEvent: new (type: string, init?: object) => object;
  dispatchEvent: (event: object) => boolean;
  setTimeout: (callback: () => void, delay: number) => void;
}

interface JsdomModule {
  JSDOM: new (html: string) => { window: TestWindow };
}

interface ToastsScript {
  startAchievementToasts: (
    window: TestWindow,
    labels: { label: string; lockedLabel: string },
  ) => void;
}

const { JSDOM } = createRequire(import.meta.url)('jsdom') as JsdomModule;
const SCRIPT = pathToFileURL(
  path.join(PLATFORM_ROOT, 'public/achievement-toasts.js'),
).href;
const INTERACTIVE = 'a, button, input, select, textarea, [tabindex]';

let script: ToastsScript;

beforeAll(async () => {
  script = (await import(SCRIPT)) as ToastsScript;
});

function toDetail(name: string, changes: object = {}) {
  return {
    key: 'konami-code',
    emoji: '🎮',
    name,
    description: `description of ${name}`,
    unlocked: 1,
    total: 16,
    ...changes,
  };
}

function texts(element: TestElement): string[] {
  return Array.from(element.children, ({ textContent }) => textContent);
}

function exposedTexts(element: TestElement): string[] {
  if (element.getAttribute('aria-hidden') === 'true') {
    return [];
  }
  return element.children.length
    ? Array.from(element.children).flatMap(exposedTexts)
    : [element.textContent];
}

function open({ hidden = false } = {}) {
  const { window } = new JSDOM('<body><input id="field"></body>');
  const timers: { at: number; callback: () => void }[] = [];
  let now = 0;
  let visibility = hidden ? 'hidden' : 'visible';
  window.setTimeout = (callback, delay) => {
    timers.push({ at: now + delay, callback });
  };
  Object.defineProperty(window.document, 'visibilityState', {
    get: () => visibility,
  });
  script.startAchievementToasts(window, {
    label: 'Easter egg found!',
    lockedLabel: 'Locked',
  });

  const container = () => window.document.querySelector('.pl-toasts');
  return {
    window,
    container,
    names: () =>
      Array.from(
        container().querySelectorAll('.pl-toast__name'),
        ({ textContent }) => textContent,
      ),
    unlock: (name: string, changes?: object) => {
      window.dispatchEvent(
        new window.CustomEvent('portfolio:achievement', {
          detail: toDetail(name, changes),
        }),
      );
    },
    cheat: () => {
      window.dispatchEvent(new window.CustomEvent('portfolio:cheater'));
    },
    wait: (milliseconds: number) => {
      const end = now + milliseconds;
      for (;;) {
        timers.sort((left, right) => left.at - right.at);
        if (!timers.length || timers[0].at > end) {
          break;
        }
        const timer = timers.shift()!;
        now = timer.at;
        timer.callback();
      }
      now = end;
    },
    show: () => {
      visibility = 'visible';
      window.document.dispatchEvent(new window.Event('visibilitychange'));
    },
  };
}

describe('achievement notification', () => {
  it('has one polite live region, empty from the start', () => {
    const container = open().container();
    expect(container.getAttribute('role')).toBe('status');
    expect(container.getAttribute('aria-live')).toBe('polite');
    expect(container.innerHTML).toBe('');
  });

  it('shows nothing during the first three seconds', () => {
    const page = open();
    page.unlock('first');
    page.wait(2999);
    expect(page.names()).toEqual([]);
    page.wait(1);
    expect(page.names()).toEqual(['first']);
  });

  it('shows one at a time, in order, for five seconds each', () => {
    const page = open();
    page.wait(3000);
    page.unlock('first');
    page.unlock('second');
    page.unlock('third');
    expect(page.names()).toEqual(['first']);
    page.wait(4999);
    expect(page.names()).toEqual(['first']);
    page.wait(1);
    expect(page.names()).toEqual(['second']);
    page.wait(5000);
    expect(page.names()).toEqual(['third']);
    page.wait(5000);
    expect(page.names()).toEqual([]);
    page.unlock('fourth');
    expect(page.names()).toEqual(['fourth']);
  });

  it('waits for the tab to be visible', () => {
    const page = open({ hidden: true });
    page.unlock('first');
    page.wait(60_000);
    expect(page.names()).toEqual([]);
    page.show();
    expect(page.names()).toEqual(['first']);
  });

  it('keeps the quiet seconds when the tab becomes visible early', () => {
    const page = open({ hidden: true });
    page.unlock('first');
    page.show();
    expect(page.names()).toEqual([]);
  });

  it('describes the achievement, with the emoji left to the eyes', () => {
    const page = open();
    page.unlock('Konami Code', { unlocked: 3 });
    page.wait(3000);
    const toast = page.container().querySelector('.pl-toast')!;
    expect(texts(toast.querySelector('.pl-toast__unlocked')!)).toEqual([
      '🎮',
      'Easter egg found!',
      'Konami Code',
      'description of Konami Code',
      '3 / 16',
    ]);
    expect(
      toast.querySelector('.pl-toast__emoji')!.getAttribute('aria-hidden'),
    ).toBe('true');
  });

  it('draws a locked face that only the eyes get', () => {
    const page = open();
    page.unlock('Konami Code', { unlocked: 3 });
    page.wait(3000);
    const toast = page.container().querySelector('.pl-toast')!;
    const locked = toast.querySelector('.pl-toast__locked')!;
    expect(locked.getAttribute('aria-hidden')).toBe('true');
    expect(texts(locked)).toEqual(['🎮', 'Locked']);
    expect(exposedTexts(toast)).toEqual([
      'Easter egg found!',
      'Konami Code',
      'description of Konami Code',
      '3 / 16',
    ]);
  });

  it('forgets what was waiting when the progress is erased', () => {
    const page = open();
    page.wait(3000);
    page.unlock('first');
    page.unlock('second');
    page.cheat();
    page.unlock('Cheater');
    expect(page.names()).toEqual(['first']);
    page.wait(5000);
    expect(page.names()).toEqual(['Cheater']);
  });

  it('keeps the waiting Cheater notification when cheating again', () => {
    const page = open();
    page.unlock('first');
    page.cheat();
    page.unlock('Cheater', { key: 'cheater' });
    page.cheat();
    page.wait(3000);
    expect(page.names()).toEqual(['Cheater']);
    page.wait(5000);
    expect(page.names()).toEqual([]);
  });

  it('never takes the focus', () => {
    const page = open();
    const field = page.window.document.querySelector('#field');
    field.focus();
    page.unlock('first');
    page.wait(3000);
    expect(page.names()).toEqual(['first']);
    expect(page.window.document.activeElement).toBe(field);
    expect(page.container().querySelectorAll(INTERACTIVE)).toHaveLength(0);
  });

  it('keeps hostile text as text', () => {
    const page = open();
    const hostile = '<img src=x onerror=alert(1)>';
    page.unlock(hostile);
    page.wait(3000);
    expect(page.names()).toEqual([hostile]);
    expect(page.container().querySelector('img')).toBeNull();
  });
});

describe('start of the notification script', () => {
  async function load(head: string): Promise<TestWindow> {
    const { window } = new JSDOM(`<head>${head}</head><body></body>`);
    window.setTimeout = (callback) => callback();
    vi.stubGlobal('window', window);
    vi.stubGlobal('document', window.document);
    vi.resetModules();
    await import(SCRIPT);
    return window;
  }

  afterEach(() => vi.unstubAllGlobals());

  it('happens by itself when the page carries its data', async () => {
    const window = await load(
      `<meta name="pl-achievements" content='{"notification_label":"Found"}'>`,
    );
    expect(window.document.querySelector('.pl-toasts')).not.toBeNull();
  });

  it.each([
    ['', ''],
    [',"locked_label":"Locked"', 'Locked'],
  ])('writes the locked label of the data %j', async (field, expected) => {
    const window = await load(
      `<meta name="pl-achievements" content='{"notification_label":"Found"${field}}'>`,
    );
    window.setTimeout = () => {};
    window.dispatchEvent(
      new window.CustomEvent('portfolio:achievement', {
        detail: toDetail('first'),
      }),
    );
    expect(
      window.document.querySelector('.pl-toast__locked-label').textContent,
    ).toBe(expected);
  });

  it.each(['', '<meta name="pl-achievements" content="not json">'])(
    'does nothing with %j',
    async (head) => {
      const window = await load(head);
      expect(window.document.querySelector('.pl-toasts')).toBeNull();
    },
  );
});
