import type { User } from '../../users/entities/user.entity.js';
import type { UsersService } from '../../users/services/users.service.js';
import { ACCESS_TOKEN_COOKIE } from '../session-cookies.js';
import {
  MAX_REFUSED_SESSIONS,
  RequestSessionsService,
} from './request-sessions.service.js';
import type { SessionCookiesService } from './session-cookies.service.js';
import type { SessionTokensService } from './session-tokens.service.js';

const LIFETIME_MS = ACCESS_TOKEN_COOKIE.lifetimeSeconds * 1000;

describe('RequestSessionsService', () => {
  const account = { id: 7 } as User;
  const revoked = { accountId: 7, version: 0 };
  const findBySession = vi.fn<(id: number, version: number) => unknown>();
  let service: RequestSessionsService;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['performance'] });
    findBySession.mockReset().mockResolvedValue(null);
    service = new RequestSessionsService(
      {} as SessionCookiesService,
      {} as SessionTokensService,
      { findBySession } as unknown as UsersService,
    );
  });

  afterEach(() => vi.useRealTimers());

  it('reads a refused session once (revoked or deleted account)', async () => {
    for (let index = 0; index < 5; index++) {
      expect(await service.findAccount(revoked)).toBeNull();
    }
    expect(findBySession.mock.calls).toEqual([[7, 0]]);
  });

  it('reads an accepted session every time', async () => {
    findBySession.mockResolvedValue(account);
    expect(await service.findAccount(revoked)).toBe(account);
    expect(await service.findAccount(revoked)).toBe(account);
    expect(findBySession).toHaveBeenCalledTimes(2);
  });

  it('lets a new sign-in and another account through', async () => {
    await service.findAccount(revoked);
    findBySession.mockResolvedValue(account);
    expect(await service.findAccount({ accountId: 7, version: 1 })).toBe(
      account,
    );
    expect(await service.findAccount({ accountId: 8, version: 0 })).toBe(
      account,
    );
    expect(findBySession).toHaveBeenCalledTimes(3);
  });

  it('remembers nothing after a database error', async () => {
    const failure = new Error('connection lost');
    findBySession.mockRejectedValueOnce(failure);
    await expect(service.findAccount(revoked)).rejects.toBe(failure);
    findBySession.mockResolvedValue(account);
    expect(await service.findAccount(revoked)).toBe(account);
    expect(findBySession).toHaveBeenCalledTimes(2);
  });

  it('forgets a refusal once its token has expired', async () => {
    await service.findAccount(revoked);
    vi.advanceTimersByTime(LIFETIME_MS - 1);
    await service.findAccount(revoked);
    expect(findBySession).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1);
    await service.findAccount(revoked);
    await service.findAccount(revoked);
    expect(findBySession).toHaveBeenCalledTimes(2);
  });

  it('drops the expired refusals when it remembers another', async () => {
    await service.findAccount(revoked);
    await service.findAccount({ accountId: 8, version: 0 });
    vi.advanceTimersByTime(LIFETIME_MS);
    await service.findAccount({ accountId: 9, version: 0 });
    expect([...service['refused'].keys()]).toEqual(['9:0']);
  });

  it('keeps a bounded number of refusals, dropping the oldest', async () => {
    for (let id = 1; id <= MAX_REFUSED_SESSIONS + 1; id++) {
      await service.findAccount({ accountId: id, version: 0 });
    }
    expect(service['refused'].size).toBe(MAX_REFUSED_SESSIONS);
    findBySession.mockClear();
    await service.findAccount({ accountId: 2, version: 0 });
    expect(findBySession).not.toHaveBeenCalled();
    await service.findAccount({ accountId: 1, version: 0 });
    expect(findBySession).toHaveBeenCalledTimes(1);
  });
});
