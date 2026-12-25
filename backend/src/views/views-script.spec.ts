import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PLATFORM_ROOT } from '../common/paths.js';

interface TestWindow {
  document: { dispatchEvent: (event: object) => boolean };
  Event: new (type: string) => object;
  fetch: (...call: unknown[]) => Promise<unknown>;
}

interface JsdomModule {
  JSDOM: new (html: string, options: { url: string }) => { window: TestWindow };
}

interface ViewsScript {
  startViews: (window: TestWindow) => void;
}

const { JSDOM } = createRequire(import.meta.url)('jsdom') as JsdomModule;
const SCRIPT = pathToFileURL(path.join(PLATFORM_ROOT, 'public/views.js')).href;
const VIEW = [
  '/_views/ada',
  { method: 'POST', credentials: 'omit', keepalive: true },
];

let script: ViewsScript;

beforeAll(async () => {
  script = (await import(SCRIPT)) as ViewsScript;
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function open({
  hidden = false,
  fetch = () => Promise.resolve({}),
}: { hidden?: boolean; fetch?: () => Promise<unknown> } = {}) {
  const { window } = new JSDOM('', {
    url: 'https://sites.example.test/ada/projects/game?lang=en#top',
  });
  let visibility = hidden ? 'hidden' : 'visible';
  Object.defineProperty(window.document, 'visibilityState', {
    get: () => visibility,
  });
  const sent = vi.fn(fetch);
  window.fetch = sent;
  script.startViews(window);
  return {
    sent,
    async show(state: 'visible' | 'hidden') {
      visibility = state;
      window.document.dispatchEvent(new window.Event('visibilitychange'));
      await settle();
    },
  };
}

describe('views script', () => {
  it('sends one view of the portfolio, without body or cookie', async () => {
    const page = open();
    await settle();
    expect(page.sent.mock.calls).toEqual([VIEW]);
  });

  it('waits for a hidden page to be shown', async () => {
    const page = open({ hidden: true });
    await page.show('hidden');
    expect(page.sent).not.toHaveBeenCalled();
    await page.show('visible');
    expect(page.sent.mock.calls).toEqual([VIEW]);
  });

  it.each([false, true])(
    'never sends it twice (hidden at first: %s)',
    async (hidden) => {
      const page = open({ hidden });
      for (const state of ['visible', 'hidden', 'visible'] as const) {
        await page.show(state);
      }
      expect(page.sent).toHaveBeenCalledOnce();
    },
  );

  it.each([
    ['rejected', () => Promise.reject(new TypeError('Failed to fetch'))],
    [
      'throwing',
      () => {
        throw new TypeError('blocked');
      },
    ],
  ])('stays silent about a %s request', async (_, fetch) => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    const page = open({ fetch });
    await settle();
    await settle();
    process.off('unhandledRejection', unhandled);
    expect(page.sent).toHaveBeenCalledOnce();
    expect(unhandled).not.toHaveBeenCalled();
  });
});
