import { ExecutionContext, NotFoundException } from '@nestjs/common';
import { InvalidSessionException } from '../exceptions/auth/invalid-session.exception.js';
import type { User } from '../../users/entities/user.entity.js';
import { AdminGuard } from './admin.guard.js';
import type { AuthenticatedRequest, SessionGuard } from './session.guard.js';

describe('AdminGuard', () => {
  const canActivate = vi.fn();
  const guard = new AdminGuard({ canActivate } as unknown as SessionGuard);

  function activate() {
    const request = {
      method: 'GET',
      originalUrl: '/api/admin/reports?page=2',
    } as AuthenticatedRequest;
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    return guard.canActivate(context);
  }

  function signedInAs(role: User['role']) {
    canActivate.mockImplementation((context: ExecutionContext) => {
      context.switchToHttp().getRequest<AuthenticatedRequest>().account = {
        role,
      } as User;
      return Promise.resolve(true);
    });
  }

  async function answer(): Promise<NotFoundException> {
    const error = await activate().catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(NotFoundException);
    return error as NotFoundException;
  }

  beforeEach(() => vi.resetAllMocks());

  it('lets an administrator in', async () => {
    signedInAs('admin');
    await expect(activate()).resolves.toBe(true);
  });

  it('answers a normal account as an unknown route', async () => {
    signedInAs('user');
    expect((await answer()).getResponse()).toMatchObject({
      message: 'Cannot GET /api/admin/reports?page=2',
      statusCode: 404,
    });
  });

  it('answers the same without a session', async () => {
    canActivate.mockRejectedValue(new InvalidSessionException());
    expect((await answer()).getResponse()).toMatchObject({
      message: 'Cannot GET /api/admin/reports?page=2',
      statusCode: 404,
    });
  });

  it('asks the session guard at every request', async () => {
    signedInAs('admin');
    await activate();
    signedInAs('user');
    await answer();
    expect(canActivate).toHaveBeenCalledTimes(2);
  });

  it('does not turn a database failure into a missing route', async () => {
    const failure = new Error('connection lost');
    canActivate.mockRejectedValue(failure);
    await expect(activate()).rejects.toBe(failure);
  });
});
