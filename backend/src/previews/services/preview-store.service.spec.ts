import { PUBLIC_ID_PATTERN } from '../../common/variables.global.js';
import {
  PREVIEW_LIFETIME_MS,
  PREVIEWS_IN_TOTAL,
  PREVIEWS_PER_ACCOUNT,
  PreviewStore,
} from './preview-store.service.js';

const GAME = 'abcdefgh12345678';
const TOOL = '87654321hgfedcba';

function create(store: PreviewStore, userId = 1) {
  return store.create({ userId, templateSlug: null, config: null });
}

describe('PreviewStore', () => {
  beforeEach(() => vi.useFakeTimers());

  afterEach(() => vi.useRealTimers());

  it('draws an unguessable token for each preview', () => {
    const store = new PreviewStore();
    const first = create(store);
    const second = create(store);
    expect(first.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(second.token).not.toBe(first.token);
    expect(store.get(first.token)).toBe(first);
    expect(store.get('unknown')).toBeUndefined();
  });

  it('forgets a preview after 15 minutes, however much it is used', () => {
    const store = new PreviewStore();
    const { token, expiresAt } = create(store);
    expect(expiresAt).toBe(Date.now() + PREVIEW_LIFETIME_MS);
    expect(PREVIEW_LIFETIME_MS).toBe(900_000);
    const id = store.syncProjects(token, [GAME])!.get(GAME)!;
    vi.advanceTimersByTime(PREVIEW_LIFETIME_MS - 1);
    expect(store.get(token)).toBeDefined();
    expect(store.getProject(id)).toEqual({ token, publicId: GAME });
    vi.advanceTimersByTime(1);
    expect(store.getProject(id)).toBeUndefined();
    expect(store.get(token)).toBeUndefined();
    expect(store.syncProjects(token, [GAME])).toBeNull();
  });

  it('evicts the oldest preview of an account and its projects', () => {
    const store = new PreviewStore();
    const other = create(store, 2);
    const first = create(store);
    const id = store.syncProjects(first.token, [GAME])!.get(GAME)!;
    const kept = Array.from({ length: PREVIEWS_PER_ACCOUNT - 1 }, () =>
      create(store),
    );
    expect(store.get(first.token)).toBeDefined();
    kept.push(create(store));
    expect(PREVIEWS_PER_ACCOUNT).toBe(5);
    expect(store.get(first.token)).toBeUndefined();
    expect(store.getProject(id)).toBeUndefined();
    expect(kept.every(({ token }) => store.get(token))).toBe(true);
    expect(store.get(other.token)).toBeDefined();
  });

  it('evicts the oldest preview of all over the total limit', () => {
    const store = new PreviewStore();
    const first = create(store, 0);
    const second = create(store, 1);
    const id = store.syncProjects(first.token, [GAME])!.get(GAME)!;
    for (let userId = 2; userId < PREVIEWS_IN_TOTAL; userId += 1) {
      create(store, userId);
    }
    expect(PREVIEWS_IN_TOTAL).toBe(1000);
    expect(store.get(first.token)).toBeDefined();
    create(store, PREVIEWS_IN_TOTAL);
    expect(store.get(first.token)).toBeUndefined();
    expect(store.getProject(id)).toBeUndefined();
    expect(store.get(second.token)).toBeDefined();
  });

  it('sweeps the expired previews when one is created', () => {
    const store = new PreviewStore();
    const { token } = create(store);
    const id = store.syncProjects(token, [GAME])!.get(GAME)!;
    vi.advanceTimersByTime(PREVIEW_LIFETIME_MS);
    create(store, 2);
    vi.setSystemTime(Date.now() - PREVIEW_LIFETIME_MS);
    expect(store.get(token)).toBeUndefined();
    expect(store.getProject(id)).toBeUndefined();
  });

  it('deletes every preview of an account and their projects', () => {
    const store = new PreviewStore();
    const other = create(store, 2);
    const first = create(store);
    const second = create(store);
    const id = store.syncProjects(first.token, [GAME])!.get(GAME)!;
    store.deleteByUser(1);
    expect(store.get(first.token)).toBeUndefined();
    expect(store.get(second.token)).toBeUndefined();
    expect(store.getProject(id)).toBeUndefined();
    expect(store.get(other.token)).toBe(other);
  });

  it('gives each project a stable temporary id of the public format', () => {
    const store = new PreviewStore();
    const { token } = create(store);
    const ids = new Map(store.syncProjects(token, [GAME, TOOL]));
    expect(ids.get(GAME)).toMatch(PUBLIC_ID_PATTERN);
    expect(ids.get(GAME)).not.toBe(GAME);
    expect(ids.get(GAME)).not.toBe(ids.get(TOOL));
    expect(new Map(store.syncProjects(token, [GAME, TOOL]))).toEqual(ids);

    const other = create(store);
    expect(store.syncProjects(other.token, [GAME])!.get(GAME)).not.toBe(
      ids.get(GAME),
    );
  });

  it('drops the id of a project that is no longer listed', () => {
    const store = new PreviewStore();
    const { token } = create(store);
    const ids = new Map(store.syncProjects(token, [GAME, TOOL]));
    const kept = store.syncProjects(token, [TOOL])!;
    expect([...kept]).toEqual([[TOOL, ids.get(TOOL)]]);
    expect(store.getProject(ids.get(GAME)!)).toBeUndefined();
    expect(store.getProject(ids.get(TOOL)!)).toEqual({
      token,
      publicId: TOOL,
    });
  });
});
