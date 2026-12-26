import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RequestSessionsService } from '../../auth/services/request-sessions.service.js';
import type { SessionCookiesService } from '../../auth/services/session-cookies.service.js';
import type {
  Session,
  SessionTokensService,
} from '../../auth/services/session-tokens.service.js';
import type { User } from '../../users/entities/user.entity.js';
import type { UsersRepository } from '../../users/persistence/users.repository.js';
import { UsersService } from '../../users/services/users.service.js';
import { type AuthenticatedRequest, SessionGuard } from './session.guard.js';

describe('SessionGuard', () => {
  const account = { id: 7, sessionVersion: 2 } as User;
  const session = { accountId: 7, version: 2 };

  function activate(
    read: Session | null,
    findById: () => Promise<User | null>,
    request = {} as AuthenticatedRequest,
  ) {
    const guard = new SessionGuard(
      new RequestSessionsService(
        { read: () => 'token' } as unknown as SessionCookiesService,
        {
          readSession: () => Promise.resolve(read),
        } as unknown as SessionTokensService,
        new UsersService(
          { findById } as unknown as UsersRepository,
          new ConfigService(),
        ),
      ),
    );
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    return { request, allowed: guard.canActivate(context) };
  }

  it('puts the account of a valid token on the request', async () => {
    const findById = vi.fn(() => Promise.resolve(account));
    const { request, allowed } = activate(session, findById);
    expect(await allowed).toBe(true);
    expect(request.account).toBe(account);
    expect(findById.mock.calls).toEqual([[7]]);
  });

  it('does not look up again the account already on the request', async () => {
    const findById = vi.fn(() => Promise.resolve(account));
    const { allowed } = activate(session, findById, {
      account,
    } as AuthenticatedRequest);
    expect(await allowed).toBe(true);
    expect(findById).not.toHaveBeenCalled();
  });

  it.each([
    ['an unreadable token', null, account],
    ['a deleted account', session, null],
    ['a revoked session', { accountId: 7, version: 1 }, account],
    ['a version the account never had', { accountId: 7, version: 3 }, account],
  ])('answers 401 to %s', async (_, read, found) => {
    const { request, allowed } = activate(read, () => Promise.resolve(found));
    await expect(allowed).rejects.toThrow(UnauthorizedException);
    expect(request.account).toBeUndefined();
  });

  it('does not turn a database failure into a signed-out session', async () => {
    const failure = new Error('connection lost');
    const { allowed } = activate(session, () => Promise.reject(failure));
    await expect(allowed).rejects.toBe(failure);
  });
});
