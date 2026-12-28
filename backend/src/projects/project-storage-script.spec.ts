import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import vm from 'node:vm';
import { PLATFORM_ROOT } from '../common/paths.js';

type StorageClass = abstract new () => object;

interface JsdomModule {
  JSDOM: new (
    html: string,
    options: { url: string },
  ) => { window: { Storage: StorageClass } };
}

interface Message {
  type: string;
  area?: string;
  text?: string;
  local?: string;
  session?: string;
}

type Listener = (event: { source: unknown; data: unknown }) => void;

type Stored = Record<string, unknown> & {
  length: number;
  getItem: (key: unknown) => string | null;
  setItem: (key: unknown, value: unknown) => void;
  removeItem: (key: unknown) => void;
  clear: () => void;
  key: (index: number) => string | null;
};

const { JSDOM } = createRequire(import.meta.url)('jsdom') as JsdomModule;
const SCRIPT = readFileSync(
  path.join(PLATFORM_ROOT, 'project/project-storage.js'),
  'utf8',
);
const LIMIT = 256_000;
const ADDRESS = 'https://example.test/ada/projects/game';
const PAGE = 'https://abc.example.test/index.html';

function encode(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function decode(fragment: string): {
  local: string;
  session: string;
  hash: string;
} {
  return JSON.parse(
    Buffer.from(fragment.replace('#pl-save=', ''), 'base64url').toString(),
  ) as { local: string; session: string; hash: string };
}

function saved(local: [string, string][], hash = ''): string {
  return `#pl-save=${encode({
    local: JSON.stringify(local),
    session: '[]',
    hash,
  })}`;
}

interface Options {
  framed?: boolean;
  fragment?: string;
  address?: string;
}

function run({ framed = true, fragment = saved([]), address }: Options = {}) {
  const listeners = new Set<Listener>();
  const parent = { postMessage: vi.fn<(data: Message) => void>() };
  const location = {
    href: `${PAGE}${fragment}`,
    get hash(): string {
      const at = this.href.indexOf('#');
      return at === -1 ? '' : this.href.slice(at);
    },
    replace: vi.fn(),
    reload: vi.fn(),
  };
  const remove = vi.fn();
  const { window } = new JSDOM('', { url: 'https://abc.example.test' });
  const context: Record<string, unknown> = {
    Storage: window.Storage,
    DOMException,
    TextEncoder,
    TextDecoder,
    atob,
    btoa,
    queueMicrotask,
    location,
    history: {
      state: null,
      replaceState: (_state: unknown, _title: string, url: string) => {
        location.href = url;
      },
    },
    document: {
      currentScript: { dataset: { plPage: address }, remove },
    },
    stop: vi.fn(),
    addEventListener: (_type: string, listener: Listener) =>
      listeners.add(listener),
    removeEventListener: (_type: string, listener: Listener) =>
      listeners.delete(listener),
  };
  context.window = context;
  context.parent = framed ? parent : context;
  vm.createContext(context);
  vm.runInContext(SCRIPT, context);
  return {
    context,
    parent,
    location,
    remove,
    stop: context.stop as ReturnType<typeof vi.fn>,
    local: context.localStorage as Stored,
    session: context.sessionStorage as Stored,
    Storage: window.Storage,
    receive: (source: unknown, data: unknown) =>
      [...listeners].forEach((listener) => listener({ source, data })),
    sent: async () => {
      await Promise.resolve();
      return parent.postMessage.mock.calls.map(([data]) => data);
    },
  };
}

describe('project storage script', () => {
  it('leaves only the two storages behind', () => {
    const { context, remove } = run();
    expect(remove).toHaveBeenCalled();
    expect(Object.keys(context)).toContain('localStorage');
    expect(Object.keys(context)).toContain('sessionStorage');
    expect(context).not.toHaveProperty('LIMIT');
    expect(context).not.toHaveProperty('createArea');
  });

  it('restores the saves and removes them from the address', () => {
    const { local, location, stop } = run({
      fragment: saved([['best', '42 é 🎮']], '#level-2'),
    });
    expect(local.getItem('best')).toBe('42 é 🎮');
    expect(location.href).toBe(`${PAGE}#level-2`);
    expect(stop).not.toHaveBeenCalled();
  });

  it('removes the whole fragment when the game had none', () => {
    expect(run().location.href).toBe(PAGE);
  });

  it.each([
    '#pl-save=',
    '#pl-save=%%%',
    `#pl-save=${encode(null)}`,
    `#pl-save=${encode(3)}`,
    `#pl-save=${encode({ local: '{', session: '7', hash: 4 })}`,
    `#pl-save=${encode({ local: '[[1,2],["a"],null]', session: {} })}`,
  ])('starts empty on the damaged payload %s', (fragment) => {
    const { local, session, location } = run({ fragment });
    expect(local.length).toBe(0);
    expect(session.length).toBe(0);
    expect(location.href).toBe(PAGE);
  });

  it('behaves like a Storage', () => {
    const { local, Storage } = run();
    expect(local).toBeInstanceOf(Storage);
    expect(local.getItem('missing')).toBeNull();
    expect(local.missing).toBeUndefined();
    local.setItem('score', 12);
    local.name = false;
    local.setItem(3, null);
    local.setItem('empty', '');
    expect(local.getItem('score')).toBe('12');
    expect(local.getItem('name')).toBe('false');
    expect(local['3']).toBe('null');
    expect(local.getItem('empty')).toBe('');
    expect(local.length).toBe(4);
    expect('score' in local).toBe(true);
    expect('getItem' in local).toBe(true);
    expect(Object.keys(local)).toEqual(['score', 'name', '3', 'empty']);
    expect({ ...local }).toEqual({
      score: '12',
      name: 'false',
      3: 'null',
      empty: '',
    });
    expect(local.key(0)).toBe('score');
    expect(local.key(9)).toBeNull();
    expect(delete local.name).toBe(true);
    local.removeItem('score');
    expect(local.length).toBe(2);
    local.clear();
    expect(local.length).toBe(0);
  });

  it('treats __proto__ and method names as ordinary keys', () => {
    const { local, Storage } = run();
    local.setItem('__proto__', 'a');
    local.setItem('getItem', 'b');
    local.setItem('length', 'c');
    expect(local.getItem('__proto__')).toBe('a');
    expect(local.getItem('getItem')).toBe('b');
    expect(local.length).toBe(3);
    expect(Object.keys(local)).toEqual(['__proto__', 'getItem', 'length']);
    expect(Object.getPrototypeOf(local)).toBe(Storage.prototype);
    expect(({} as Record<string, unknown>).a).toBeUndefined();
  });

  it('keeps the two areas apart', () => {
    const { local, session } = run();
    local.setItem('a', 'local');
    session.setItem('a', 'session');
    expect(local.getItem('a')).toBe('local');
    expect(session.getItem('a')).toBe('session');
  });

  it('sends the changes of one turn once', async () => {
    const { local, session, sent } = run();
    local.setItem('a', '1');
    local.setItem('b', '2');
    session.setItem('c', '3');
    expect(await sent()).toEqual([
      { type: 'pl-storage-save', area: 'local', text: '[["a","1"],["b","2"]]' },
      { type: 'pl-storage-save', area: 'session', text: '[["c","3"]]' },
    ]);
    local.setItem('a', '1');
    local.removeItem('missing');
    expect(await sent()).toHaveLength(2);
    local.clear();
    expect((await sent()).at(-1)).toEqual({
      type: 'pl-storage-save',
      area: 'local',
      text: '[]',
    });
  });

  it('refuses to grow past the limit and keeps the old value', async () => {
    const { local, sent } = run();
    const room = LIMIT - JSON.stringify([['a', '']]).length;
    local.setItem('a', 'x'.repeat(room));
    expect((await sent())[0].text).toHaveLength(LIMIT);
    for (const value of ['x'.repeat(room + 1), '"'.repeat(room)]) {
      expect(() => local.setItem('a', value)).toThrow(
        expect.objectContaining({ name: 'QuotaExceededError' }),
      );
    }
    expect(() => local.setItem('b', '')).toThrow(DOMException);
    expect(() => {
      local.b = '';
    }).toThrow(DOMException);
    expect(local.getItem('a')).toHaveLength(room);
    expect(local.length).toBe(1);
    local.removeItem('a');
    local.setItem('b', 'fits');
    expect(local.getItem('b')).toBe('fits');
  });

  it('asks for the saves and runs nothing when it has none', () => {
    const game = run({ fragment: '#level-3' });
    expect(game.stop).toHaveBeenCalled();
    expect(game.parent.postMessage).toHaveBeenCalledWith(
      { type: 'pl-storage-request' },
      '*',
    );
    expect(game.location.reload).not.toHaveBeenCalled();
  });

  it('reloads with the saves answered by its parent only', () => {
    const game = run({ fragment: '#level-3' });
    const answer = {
      type: 'pl-storage-restore',
      local: '[["best","7"]]',
      session: '[]',
    };
    game.receive({}, answer);
    game.receive(game.parent, { type: 'other' });
    expect(game.location.reload).not.toHaveBeenCalled();
    game.receive(game.parent, answer);
    game.receive(game.parent, answer);
    expect(game.location.reload).toHaveBeenCalledTimes(1);
    expect(game.location.href.startsWith(`${PAGE}#pl-save=`)).toBe(true);
    expect(decode(game.location.hash)).toEqual({
      local: '[["best","7"]]',
      session: '[]',
      hash: '#level-3',
    });
  });

  it('does not reload when the address cannot be written', () => {
    const game = run({ fragment: '' });
    (game.context.history as { replaceState: () => void }).replaceState =
      () => {
        throw new Error('refused');
      };
    game.receive(game.parent, {
      type: 'pl-storage-restore',
      local: '[]',
      session: '[]',
    });
    expect(game.location.reload).not.toHaveBeenCalled();
  });

  it('leaves the top level for the portfolio page', () => {
    const game = run({ framed: false, fragment: '', address: ADDRESS });
    expect(game.stop).toHaveBeenCalled();
    expect(game.location.replace).toHaveBeenCalledWith(ADDRESS);
    expect(game.local).toBeUndefined();
  });

  it('keeps saves in memory at the top level of a preview', async () => {
    const game = run({ framed: false, fragment: '' });
    game.local.setItem('a', '1');
    expect(game.local.getItem('a')).toBe('1');
    await Promise.resolve();
    expect(game.location.replace).not.toHaveBeenCalled();
    expect(game.stop).not.toHaveBeenCalled();
    expect(game.parent.postMessage).not.toHaveBeenCalled();
  });
});
