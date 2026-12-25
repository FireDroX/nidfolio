import { MAX_KEYS, RateLimitCounter } from './rate-limit-counter.js';
import { RATE_LIMITS, type RateLimits } from './rate-limits.js';

describe('RateLimitCounter', () => {
  const limits: RateLimits = {
    ...RATE_LIMITS,
    view: { limit: 3, windowMs: 60_000, by: 'address' },
    report: { limit: 2, windowMs: 3_600_000, by: 'address' },
  };
  let counter: RateLimitCounter;

  const sizeOf = (name: 'view' | 'report') =>
    counter['counters'].get(name)?.size ?? 0;
  const refusals = (name: 'view' | 'report', key: string, count: number) =>
    Array.from({ length: count }, () => counter.hit(name, key).isExceeded);

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['performance', 'setInterval', 'clearInterval', 'Date'],
    });
    counter = new RateLimitCounter(limits);
  });

  afterEach(() => {
    counter.onApplicationShutdown();
    vi.useRealTimers();
  });

  it('lets exactly the limit through', () => {
    expect(counter.hit('view', 'a')).toEqual({
      limit: 3,
      remaining: 2,
      resetSeconds: 60,
      isExceeded: false,
    });
    expect(refusals('view', 'a', 4)).toEqual([false, false, true, true]);
    expect(counter.hit('view', 'b').isExceeded).toBe(false);
  });

  it('starts a window at the first request and ends it on time', () => {
    refusals('view', 'a', 2);
    vi.advanceTimersByTime(40_500);
    refusals('view', 'a', 1);
    expect(counter.hit('view', 'a')).toMatchObject({
      remaining: 0,
      resetSeconds: 20,
      isExceeded: true,
    });
    vi.advanceTimersByTime(19_499);
    expect(counter.hit('view', 'a')).toMatchObject({
      resetSeconds: 1,
      isExceeded: true,
    });
    vi.advanceTimersByTime(1);
    expect(counter.hit('view', 'a')).toMatchObject({
      remaining: 2,
      resetSeconds: 60,
      isExceeded: false,
    });
  });

  it('does not follow a change of the system clock', () => {
    refusals('view', 'a', 3);
    vi.setSystemTime(Date.now() + 24 * 3_600_000);
    expect(counter.hit('view', 'a').isExceeded).toBe(true);
  });

  it('tells that a key is exhausted only when its next request would be refused', () => {
    expect(counter.findExceeded('view', 'a')).toBeNull();
    refusals('view', 'a', 2);
    expect(counter.findExceeded('view', 'a')).toBeNull();
    expect(counter.hit('view', 'a').isExceeded).toBe(false);
    expect(counter.findExceeded('view', 'a')).toMatchObject({
      remaining: 0,
      resetSeconds: 60,
      isExceeded: true,
    });
    vi.advanceTimersByTime(60_000);
    expect(counter.findExceeded('view', 'a')).toBeNull();
  });

  it('counts nothing when only asked', () => {
    for (let index = 0; index < 10; index++) {
      counter.findExceeded('view', 'a');
    }
    expect(counter.hit('view', 'a').remaining).toBe(2);
  });

  it('keeps each limit apart, the same key and a flood included', () => {
    refusals('report', 'a', 2);
    expect(counter.hit('view', 'a').remaining).toBe(2);
    for (let index = 0; index <= MAX_KEYS; index++) {
      counter.hit('view', `${index}`);
    }
    expect(counter.hit('report', 'a').isExceeded).toBe(true);
  });

  it('keeps 20 000 keys at most and forgets the oldest', () => {
    expect(MAX_KEYS).toBe(20_000);
    refusals('view', 'oldest', 3);
    refusals('view', 'second', 3);
    for (let index = 2; index < MAX_KEYS; index++) {
      counter.hit('view', `${index}`);
    }
    expect(sizeOf('view')).toBe(MAX_KEYS);
    expect(counter.findExceeded('view', 'oldest')).not.toBeNull();

    counter.hit('view', 'newcomer');

    expect(sizeOf('view')).toBe(MAX_KEYS);
    expect(counter.findExceeded('view', 'oldest')).toBeNull();
    expect(counter.findExceeded('view', 'second')).not.toBeNull();
  });

  it('drops the expired keys before any live one', () => {
    vi.advanceTimersByTime(10_000);
    counter.hit('view', 'renewed');
    for (let index = 1; index < MAX_KEYS / 2; index++) {
      counter.hit('view', `old-${index}`);
    }
    vi.advanceTimersByTime(30_000);
    for (let index = MAX_KEYS / 2; index < MAX_KEYS; index++) {
      counter.hit('view', `new-${index}`);
    }
    vi.advanceTimersByTime(30_000);

    counter.hit('view', 'renewed');
    expect(sizeOf('view')).toBe(MAX_KEYS);
    counter.hit('view', 'newcomer');
    expect(sizeOf('view')).toBe(MAX_KEYS / 2 + 2);
  });

  it('sweeps the expired keys of an idle server', () => {
    counter.hit('view', 'a');
    counter.hit('report', 'a');
    vi.advanceTimersByTime(30_000);
    counter.hit('view', 'b');
    vi.advanceTimersByTime(30_000);
    expect(sizeOf('view')).toBe(1);
    expect(sizeOf('report')).toBe(1);
    vi.advanceTimersByTime(3_600_000);
    expect(sizeOf('view')).toBe(0);
    expect(sizeOf('report')).toBe(0);
  });

  it('forgets everything and stops sweeping on shutdown', () => {
    counter.hit('view', 'a');
    counter.onApplicationShutdown();
    expect(sizeOf('view')).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
