import { CanActivate, ExecutionContext, UseGuards } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { RequestSessionsService } from '../../auth/services/request-sessions.service.js';
import type { Origins } from '../../origins/origins.interface.js';
import type { User } from '../../users/entities/user.entity.js';
import { RateLimit } from '../decorators/rate-limit.decorator.js';
import { RequireSiteOrigin } from '../decorators/site-origin.decorator.js';
import { ForbiddenOriginException } from '../exceptions/auth/forbidden-origin.exception.js';
import { TooManyRequestsException } from '../exceptions/rate-limits/too-many-requests.exception.js';
import { RateLimitCounter } from '../rate-limits/rate-limit-counter.js';
import { RATE_LIMITS, type RateLimits } from '../rate-limits/rate-limits.js';
import { AdminGuard } from './admin.guard.js';
import { OriginGuard } from './origin.guard.js';
import { ApiRateLimitGuard, UsageRateLimitGuard } from './rate-limit.guard.js';
import { type AuthenticatedRequest, SessionGuard } from './session.guard.js';

@UseGuards(SessionGuard)
class AccountRoutes {
  list() {}

  @RateLimit('preview')
  preview() {}
}

@UseGuards(AdminGuard)
class AdminRoutes {
  list() {}
}

class UnknownGuard {
  canActivate() {
    return true;
  }
}

@UseGuards(UnknownGuard)
class OtherRoutes {
  list() {}
}

class PublicRoutes {
  health() {}

  @RateLimit('report')
  report() {}

  @RequireSiteOrigin()
  @RateLimit('report')
  view() {}

  @UseGuards(SessionGuard)
  me() {}
}

@RateLimit('projectFiles')
class FileRoutes {
  file() {}
}

type Route = [new () => object, string];

const ACCOUNT: Route = [AccountRoutes, 'list'];
const PREVIEW: Route = [AccountRoutes, 'preview'];
const HEALTH: Route = [PublicRoutes, 'health'];
const REPORT: Route = [PublicRoutes, 'report'];
const ADDRESS = '203.0.113.9';
const APP = 'https://app.example.com';
const SITE = 'https://example.com';
const FOREIGN = { method: 'POST', origin: 'https://evil.example' };

describe('rate limit guards', () => {
  const limits: RateLimits = {
    ...RATE_LIMITS,
    apiAccount: { limit: 3, windowMs: 60_000, by: 'account' },
    apiAddress: { limit: 2, windowMs: 60_000, by: 'address' },
    preview: { limit: 2, windowMs: 60_000, by: 'account' },
    report: { limit: 1, windowMs: 3_600_000, by: 'address' },
    projectFiles: { limit: 1, windowMs: 60_000, by: 'address' },
  };
  const account = { id: 7 } as User;
  const session = { accountId: 7, version: 0 };
  const read = vi.fn();
  const findAccount = vi.fn();
  let counter: RateLimitCounter;
  let guards: CanActivate[];

  async function send(
    [controller, method]: Route,
    {
      url = '/api/thing',
      ip = ADDRESS,
      method: verb = 'GET',
      origin = APP,
    } = {},
  ) {
    const headers: Record<string, unknown> = {};
    const request = {
      url,
      ip,
      method: verb,
      headers: { origin },
    } as AuthenticatedRequest;
    const context = {
      getClass: () => controller,
      getHandler: () =>
        (controller.prototype as Record<string, () => void>)[method],
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => ({
          setHeader: (name: string, value: unknown) => (headers[name] = value),
        }),
      }),
    } as unknown as ExecutionContext;
    const run = async () => {
      for (const guard of guards) {
        await guard.canActivate(context);
      }
    };
    const error = await run().then(
      () => undefined,
      (reason: unknown) => reason,
    );
    return { request, headers, error };
  }

  async function allowed(count: number, route: Route, options?: object) {
    for (let index = 0; index < count; index++) {
      expect((await send(route, options)).error).toBeUndefined();
    }
  }

  const refused = async (route: Route, options?: object) =>
    expect((await send(route, options)).error).toBeInstanceOf(
      TooManyRequestsException,
    );

  beforeEach(() => {
    vi.resetAllMocks();
    read.mockResolvedValue(session);
    findAccount.mockResolvedValue(account);
    counter = new RateLimitCounter(limits);
    const origins = { app: new URL(APP), site: new URL(SITE) } as Origins;
    guards = [
      new ApiRateLimitGuard(
        new Reflector(),
        counter,
        { read, findAccount } as unknown as RequestSessionsService,
        origins,
      ),
      new OriginGuard(new Reflector(), origins),
      new UsageRateLimitGuard(new Reflector(), counter, limits),
    ];
  });

  afterEach(() => counter.onApplicationShutdown());

  it.each<[string, Route]>([
    ['a session controller', ACCOUNT],
    ['an administration controller', [AdminRoutes, 'list']],
    ['a session method', [PublicRoutes, 'me']],
  ])('counts %s by account, whatever the address', async (_, route) => {
    for (const ip of ['203.0.113.1', '203.0.113.2', '203.0.113.3']) {
      const { request, error } = await send(route, { ip });
      expect(error).toBeUndefined();
      expect(request.account).toBe(account);
    }
    await refused(route, { ip: '203.0.113.4' });
    findAccount.mockResolvedValue({ id: 8 });
    read.mockResolvedValue({ accountId: 8, version: 0 });
    await allowed(3, route, { ip: '203.0.113.1' });
  });

  it('asks the database nothing once the account is over its limit', async () => {
    await allowed(3, ACCOUNT);
    findAccount.mockClear();
    const { headers, error } = await send(ACCOUNT);
    expect(error).toBeInstanceOf(TooManyRequestsException);
    expect(headers).toEqual({ 'Retry-After': 60 });
    expect(findAccount).not.toHaveBeenCalled();
  });

  it.each([
    [
      'no readable session (none, forged or expired)',
      () => read.mockResolvedValue(null),
    ],
    [
      'a revoked session or a deleted account',
      () => findAccount.mockResolvedValue(null),
    ],
  ])('counts %s by address and leaves the account alone', async (_, break_) => {
    break_();
    await allowed(2, ACCOUNT);
    await refused(ACCOUNT);
    await allowed(2, ACCOUNT, { ip: '203.0.113.10' });
    await refused(HEALTH);
    expect((await send(ACCOUNT, { ip: '203.0.113.11' })).request.account).toBe(
      undefined,
    );

    read.mockResolvedValue(session);
    findAccount.mockResolvedValue(account);
    const { headers } = await send(ACCOUNT);
    expect(headers['X-RateLimit-Remaining']).toBe(2);
  });

  it.each<[string, Route]>([
    ['a public route', HEALTH],
    ['a route behind an unknown guard', [OtherRoutes, 'list']],
  ])('counts %s by address, session cookie or not', async (_, route) => {
    await allowed(2, route);
    await refused(route);
    expect(read).not.toHaveBeenCalled();
    await allowed(2, route, { ip: '203.0.113.10' });
  });

  it('does not turn a database failure into a signed-out session', async () => {
    const failure = new Error('connection lost');
    findAccount.mockRejectedValue(failure);
    expect((await send(ACCOUNT)).error).toBe(failure);
  });

  it('groups the IPv6 addresses of a network', async () => {
    await allowed(1, HEALTH, { ip: '2001:db8:1:2::1' });
    await allowed(1, HEALTH, { ip: '2001:db8:1:2:ffff::9' });
    await refused(HEALTH, { ip: '2001:db8:1:2::3' });
    await allowed(1, HEALTH, { ip: '2001:db8:1:3::1' });
  });

  it('adds the limit of the usage to the one of the API', async () => {
    const first = await send(PREVIEW);
    expect(first.headers).toEqual({
      'X-RateLimit-Limit': 3,
      'X-RateLimit-Remaining': 2,
      'X-RateLimit-Reset': 60,
      'X-RateLimit-Limit-preview': 2,
      'X-RateLimit-Remaining-preview': 1,
      'X-RateLimit-Reset-preview': 60,
    });
    await allowed(1, PREVIEW);
    const beyond = await send(PREVIEW);
    expect(beyond.error).toBeInstanceOf(TooManyRequestsException);
    expect(beyond.headers['Retry-After']).toBe(60);
    await refused(ACCOUNT);
  });

  it('does not count an account usage without an account', async () => {
    read.mockResolvedValue(null);
    await allowed(2, PREVIEW);
    read.mockResolvedValue(session);
    await allowed(2, PREVIEW);
  });

  it('does not spend the usage on a request the API limit refuses', async () => {
    await allowed(2, HEALTH);
    await refused(REPORT);
    expect(counter.findExceeded('report', ADDRESS)).toBeNull();
  });

  it('counts a public usage by address, with its own delay', async () => {
    await allowed(1, REPORT);
    const { headers, error } = await send(REPORT);
    expect(error).toBeInstanceOf(TooManyRequestsException);
    expect(headers['Retry-After']).toBe(3600);
    await allowed(1, REPORT, { ip: '203.0.113.10' });
  });

  it('counts a write refused for its origin on the API address limit only', async () => {
    for (let index = 0; index < 2; index++) {
      const { error, headers } = await send(REPORT, FOREIGN);
      expect(error).toBeInstanceOf(ForbiddenOriginException);
      expect(headers['X-RateLimit-Remaining']).toBe(1 - index);
      expect(headers).not.toHaveProperty('X-RateLimit-Limit-report');
    }
    await refused(REPORT, FOREIGN);
    expect(counter.findExceeded('report', ADDRESS)).toBeNull();
  });

  it('does not read the session of a write refused for its origin', async () => {
    for (let index = 0; index < 2; index++) {
      const { error, request } = await send(PREVIEW, FOREIGN);
      expect(error).toBeInstanceOf(ForbiddenOriginException);
      expect(request.account).toBeUndefined();
    }
    await refused(PREVIEW, FOREIGN);
    expect(read).not.toHaveBeenCalled();
    expect(findAccount).not.toHaveBeenCalled();
    const { headers } = await send(PREVIEW, { method: 'POST' });
    expect(headers['X-RateLimit-Remaining']).toBe(2);
    expect(headers['X-RateLimit-Remaining-preview']).toBe(1);
  });

  it('counts no usage for a portfolio write refused for its origin', async () => {
    const url = '/_site/_views/demo';
    const view: Route = [PublicRoutes, 'view'];
    for (let index = 0; index < 3; index++) {
      const { error, headers } = await send(view, { url, ...FOREIGN });
      expect(error).toBeInstanceOf(ForbiddenOriginException);
      expect(headers).toEqual({});
    }
    await allowed(1, view, { url, method: 'POST', origin: SITE });
  });

  it('counts a usage outside the API, and nothing else there', async () => {
    const url = '/_projects/abcdefgh12345678/';
    const file: Route = [FileRoutes, 'file'];
    const { headers } = await send(file, { url });
    expect(Object.keys(headers)).toEqual([
      'X-RateLimit-Limit-projectFiles',
      'X-RateLimit-Remaining-projectFiles',
      'X-RateLimit-Reset-projectFiles',
    ]);
    await refused(file, { url });
    for (let index = 0; index < 5; index++) {
      expect((await send(HEALTH, { url })).headers).toEqual({});
    }
    expect(read).not.toHaveBeenCalled();
  });
});
