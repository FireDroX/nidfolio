import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import type { SessionCookiesService } from '../../auth/services/session-cookies.service.js';
import type { SessionTokensService } from '../../auth/services/session-tokens.service.js';
import type { User } from '../../users/entities/user.entity.js';
import type { UsersService } from '../../users/services/users.service.js';
import { type AuthenticatedRequest, SessionGuard } from './session.guard.js';

describe('SessionGuard', () => {
  const account = { id: 7 } as User;

  function activate(
    accountId: number | null,
    findById: () => Promise<User | null>,
  ) {
    const request = {} as AuthenticatedRequest;
    const guard = new SessionGuard(
      { read: () => 'token' } as unknown as SessionCookiesService,
      {
        readSession: () => Promise.resolve(accountId),
      } as unknown as SessionTokensService,
      { findById } as unknown as UsersService,
    );
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    return { request, allowed: guard.canActivate(context) };
  }

  it('puts the account of a valid token on the request', async () => {
    const { request, allowed } = activate(7, () => Promise.resolve(account));
    expect(await allowed).toBe(true);
    expect(request.account).toBe(account);
  });

  it.each([
    ['an unreadable token', null, account],
    ['a deleted account', 7, null],
  ])('answers 401 to %s', async (_, accountId, found) => {
    const { allowed } = activate(accountId, () => Promise.resolve(found));
    await expect(allowed).rejects.toThrow(UnauthorizedException);
  });

  it('does not turn a database failure into a signed-out session', async () => {
    const failure = new Error('connection lost');
    const { allowed } = activate(7, () => Promise.reject(failure));
    await expect(allowed).rejects.toBe(failure);
  });
});
