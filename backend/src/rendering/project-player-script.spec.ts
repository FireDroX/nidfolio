import { Liquid } from 'liquidjs';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { PLATFORM_ROOT } from '../common/paths.js';

interface Frame {
  src: string;
  isConnected: boolean;
  contentWindow: { postMessage: (data: unknown, target: string) => void };
  getAttribute: (name: string) => string | null;
}

interface Element {
  hidden: boolean;
  textContent: string;
  click: () => void;
}

interface PlayerWindow {
  document: {
    body: {
      innerHTML: string;
      appendChild: (child: Frame) => Frame;
    };
    createElement: (tag: 'iframe') => Frame;
    querySelector: (selector: string) => Element | null;
    querySelectorAll: (selector: string) => ArrayLike<Frame>;
    dispatchEvent: (event: object) => boolean;
  };
  localStorage: {
    length: number;
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
  };
  Event: new (type: string) => object;
  MessageEvent: new (type: string, init: object) => object;
  PageTransitionEvent: new (type: string, init: object) => object;
  navigator: object;
  dispatchEvent: (event: object) => boolean;
  setTimeout: (callback: (value: unknown) => void, delay: number) => number;
  eval: (code: string) => void;
}

interface JsdomModule {
  JSDOM: new (
    html: string,
    options: { url: string; runScripts: 'outside-only' },
  ) => { window: PlayerWindow };
}

const { JSDOM } = createRequire(import.meta.url)('jsdom') as JsdomModule;
const SCRIPT = readFileSync(
  path.join(PLATFORM_ROOT, 'public/project-player.js'),
  'utf8',
);
const LIMIT = 256_000;
const ID = 'abcdefgh12345678';
const PROJECT = `https://${ID}.example.test/`;
const KEY = `pl-save:${ID}`;
const SAVE = '[["best","42 é"]]';

const engine = new Liquid({
  partials: path.join(PLATFORM_ROOT, 'partials'),
  extname: '.liquid',
  outputEscape: 'escape',
  strictFilters: true,
});
engine.registerFilter('platform_url', (file: string) => `/${file}`);

const PLAY_URL = '/ada/projects/game/play?lang=en';
const PAGE = readFileSync(
  path.join(PLATFORM_ROOT, 'pages/play.liquid'),
  'utf8',
);
const PROJECT_PAGE = "{% render 'platform/project-player', project: project %}";

function renderPlayer(
  preview: boolean,
  source = PROJECT_PAGE,
): Promise<string> {
  return engine.parseAndRender(
    source,
    {
      project: {
        name: 'Game',
        player_url: PROJECT,
        play_url: PLAY_URL,
        player_title: 'Game',
      },
      page: {},
      portfolio: {},
    },
    {
      globals: {
        t: { player_copied: 'Copied', player_copy_failed: 'Not copied' },
        platform: { preview },
      },
    },
  ) as Promise<string>;
}

async function setUp({
  preview = false,
  stored,
  players = 1,
  source,
  writeText,
}: {
  preview?: boolean;
  stored?: string;
  players?: number;
  source?: string;
  writeText?: (text: string) => Promise<void>;
} = {}) {
  const markup = (await renderPlayer(preview, source)).replace(
    /<script[^>]*><\/script>/g,
    '',
  );
  const { window } = new JSDOM(markup.repeat(players), {
    url: 'https://example.test/ada/projects/game',
    runScripts: 'outside-only',
  });
  if (stored !== undefined) {
    window.localStorage.setItem(KEY, stored);
  }
  if (writeText) {
    Object.defineProperty(window.navigator, 'clipboard', {
      value: { writeText },
    });
  }
  window.eval(SCRIPT);
  const frame = (index = 0) =>
    window.document.querySelectorAll('iframe')[index];
  const send = (
    data: unknown,
    {
      origin = 'null',
      source = frame().contentWindow,
    }: { origin?: string; source?: object | null } = {},
  ) =>
    window.dispatchEvent(
      new window.MessageEvent('message', { data, origin, source }),
    );
  const save = (text: unknown, area = 'local') =>
    send({ type: 'pl-storage-save', area, text });
  const leave = () => window.dispatchEvent(new window.Event('pagehide'));
  const payload = (index = 0) => {
    const [address, encoded] = frame(index).src.split('#pl-save=');
    expect(address).toBe(PROJECT);
    return JSON.parse(Buffer.from(encoded, 'base64url').toString()) as {
      local: string;
      session: string;
      hash: string;
    };
  };
  const action = (name: string) =>
    window.document.querySelector(`[data-pl-action="${name}"]`);
  const reload = () => action('reload')!.click();
  const come = (persisted: boolean) =>
    window.dispatchEvent(
      new window.PageTransitionEvent('pageshow', { persisted }),
    );
  const status = () =>
    window.document.querySelector('[role="status"]')!.textContent;
  return {
    window,
    frame,
    send,
    save,
    leave,
    payload,
    reload,
    action,
    come,
    status,
  };
}

function answerTo(frame: Frame) {
  return vi
    .spyOn(frame.contentWindow, 'postMessage')
    .mockImplementation(() => undefined);
}

describe('project player script', () => {
  it('renders the player without an address, keyed by the project', async () => {
    const markup = await renderPlayer(false);
    expect(markup).toContain(`data-pl-save="${ID}"`);
    expect(markup).toContain(`<iframe data-src="${PROJECT}"`);
    expect(markup).not.toContain('<iframe src');
    expect(await renderPlayer(true)).not.toContain('data-pl-save');
  });

  it('starts the project with its save', async () => {
    const { payload } = await setUp({ stored: SAVE });
    expect(payload()).toEqual({ local: SAVE, session: '[]', hash: '' });
  });

  it.each([undefined, '', 'x'.repeat(LIMIT + 1)])(
    'starts empty without a usable save',
    async (stored) => {
      const { payload } = await setUp({ stored });
      expect(payload().local).toBe('[]');
    },
  );

  it('writes the text of its project as it is, a little later', async () => {
    const { window, save, leave } = await setUp();
    const hostile = '<img src=x onerror=alert(1)>';
    save(hostile);
    expect(window.localStorage.getItem(KEY)).toBeNull();
    await new Promise((resolve) => window.setTimeout(resolve, 300));
    expect(window.localStorage.getItem(KEY)).toBe(hostile);
    save('x'.repeat(LIMIT));
    leave();
    expect(window.localStorage.getItem(KEY)).toHaveLength(LIMIT);
    expect(window.document.body.innerHTML).not.toContain('onerror');
    expect(window.localStorage).toHaveLength(1);
  });

  it('writes when the page is hidden', async () => {
    const { window, save } = await setUp();
    Object.defineProperty(window.document, 'visibilityState', {
      value: 'hidden',
    });
    save(SAVE);
    window.document.dispatchEvent(new window.Event('visibilitychange'));
    expect(window.localStorage.getItem(KEY)).toBe(SAVE);
  });

  it('ignores anything but its own frame and a well formed save', async () => {
    const { window, frame, send, save, leave } = await setUp({ stored: SAVE });
    const message = { type: 'pl-storage-save', area: 'local', text: 'stolen' };
    const other = window.document.body.appendChild(
      window.document.createElement('iframe'),
    );
    send(message, { source: other.contentWindow });
    send(message, { source: window });
    send(message, { source: null });
    send(message, { origin: 'https://example.test' });
    send(message, { origin: PROJECT.slice(0, -1) });
    for (const data of [
      null,
      'pl-storage-save',
      ['pl-storage-save'],
      { ...message, type: 'other' },
      { ...message, area: 'cookie' },
      { ...message, area: '__proto__' },
    ]) {
      send(data);
    }
    for (const text of [undefined, 3, {}, 'x'.repeat(LIMIT + 1)]) {
      save(text);
    }
    leave();
    expect(window.localStorage.getItem(KEY)).toBe(SAVE);
    const answer = answerTo(frame());
    send({ type: 'pl-storage-request' }, { source: other.contentWindow });
    expect(answer).not.toHaveBeenCalled();
  });

  it('answers a request with the current saves', async () => {
    const { frame, send, save } = await setUp({ stored: SAVE });
    const answer = answerTo(frame());
    save('[["a","1"]]');
    save('[["b","2"]]', 'session');
    send({ type: 'pl-storage-request' });
    expect(answer).toHaveBeenCalledWith(
      {
        type: 'pl-storage-restore',
        local: '[["a","1"]]',
        session: '[["b","2"]]',
      },
      '*',
    );
  });

  it('keeps the session saves in memory only', async () => {
    const { window, save, leave } = await setUp();
    save('[["b","2"]]', 'session');
    leave();
    expect(window.localStorage).toHaveLength(0);
  });

  it('writes nothing for a preview', async () => {
    const { window, save, leave, payload, reload } = await setUp({
      preview: true,
      stored: SAVE,
    });
    expect(payload().local).toBe('[]');
    save('[["a","1"]]');
    leave();
    expect(window.localStorage.getItem(KEY)).toBe(SAVE);
    expect(window.localStorage).toHaveLength(1);
    reload();
    expect(payload().local).toBe('[["a","1"]]');
  });

  it('restarts with a new frame and listens to that one only', async () => {
    const { window, frame, save, send, leave, payload, reload } = await setUp();
    const first = frame();
    const old = first.contentWindow;
    save(SAVE);
    reload();
    const second = frame();
    expect(second).not.toBe(first);
    expect(first.isConnected).toBe(false);
    expect(window.document.querySelectorAll('iframe')).toHaveLength(1);
    expect(second.getAttribute('sandbox')).toBe(first.getAttribute('sandbox'));
    expect(second.getAttribute('allow')).toBe(first.getAttribute('allow'));
    expect(payload().local).toBe(SAVE);
    send(
      { type: 'pl-storage-save', area: 'local', text: 'late' },
      { source: old },
    );
    leave();
    expect(window.localStorage.getItem(KEY)).toBe(SAVE);
    save('[["c","3"]]');
    reload();
    expect(payload().local).toBe('[["c","3"]]');
  });

  it('serves each player of a page its own frame', async () => {
    const { window, frame, payload, leave } = await setUp({ players: 2 });
    window.dispatchEvent(
      new window.MessageEvent('message', {
        data: { type: 'pl-storage-save', area: 'local', text: SAVE },
        origin: 'null',
        source: frame(1).contentWindow,
      }),
    );
    leave();
    expect(payload(0).local).toBe('[]');
    expect(window.localStorage.getItem(KEY)).toBe(SAVE);
  });

  it('drives the full page, without phone width nor copy button', async () => {
    const { window, frame, save, leave, payload, reload, action } = await setUp(
      {
        source: PAGE,
        stored: SAVE,
      },
    );
    expect(action('phone')).toBeNull();
    expect(action('copy')).toBeNull();
    expect(window.document.querySelector('[data-pl-actions]')!.hidden).toBe(
      false,
    );
    expect(frame().getAttribute('allow')).toBe('gamepad; autoplay');
    expect(payload().local).toBe(SAVE);
    save('[["a","1"]]');
    leave();
    expect(window.localStorage.getItem(KEY)).toBe('[["a","1"]]');
    reload();
    expect(payload().local).toBe('[["a","1"]]');
  });

  it('copies the absolute address of the full page', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    const { action, status } = await setUp({ writeText });
    expect(action('copy')!.hidden).toBe(false);
    action('copy')!.click();
    expect(writeText).toHaveBeenCalledWith(`https://example.test${PLAY_URL}`);
    await vi.waitFor(() => expect(status()).toBe('Copied'));
  });

  it('says when the address could not be copied', async () => {
    const { action, status } = await setUp({
      writeText: () => Promise.reject(new Error('denied')),
    });
    action('copy')!.click();
    await vi.waitFor(() => expect(status()).toBe('Not copied'));
  });

  it('offers no copy without a clipboard', async () => {
    const { action } = await setUp();
    expect(action('copy')!.hidden).toBe(true);
  });

  it('offers no copy in a preview, whose address is private', async () => {
    const { window, action } = await setUp({
      preview: true,
      writeText: () => Promise.resolve(),
    });
    expect(action('copy')).toBeNull();
    expect(window.document.querySelector('[data-pl-link]')).not.toBeNull();
  });

  it('restarts with the newer save when the page comes back', async () => {
    const { window, frame, leave, payload, come } = await setUp({
      stored: SAVE,
    });
    const first = frame();
    window.localStorage.setItem(KEY, '[["best","99"]]');
    come(false);
    expect(frame()).toBe(first);
    come(true);
    const second = frame();
    expect(second).not.toBe(first);
    expect(payload().local).toBe('[["best","99"]]');
    come(true);
    expect(frame()).toBe(second);
    leave();
    expect(window.localStorage.getItem(KEY)).toBe('[["best","99"]]');
  });

  it('keeps the project of a preview when the page comes back', async () => {
    const { frame, save, come } = await setUp({ preview: true, stored: SAVE });
    const first = frame();
    save('[["a","1"]]');
    come(true);
    expect(frame()).toBe(first);
  });
});
