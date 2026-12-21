import { ConsumedStatesService } from './consumed-states.service.js';

describe('ConsumedStatesService', () => {
  const states = () => new ConsumedStatesService();

  afterEach(() => vi.useRealTimers());

  it('accepts a state only once', () => {
    const consumed = states();
    const expiresAt = Date.now() + 1000;
    expect(consumed.consume('one', expiresAt)).toBe(true);
    expect(consumed.consume('one', expiresAt)).toBe(false);
    expect(consumed.consume('two', expiresAt)).toBe(true);
  });

  it('forgets a state once it has expired, and no sooner', () => {
    vi.useFakeTimers();
    const consumed = states();
    const expiresAt = Date.now() + 1000;
    consumed.consume('one', expiresAt);
    vi.advanceTimersByTime(999);
    expect(consumed.consume('one', expiresAt)).toBe(false);
    vi.advanceTimersByTime(1);
    expect(consumed.consume('one', expiresAt)).toBe(true);
  });
});
