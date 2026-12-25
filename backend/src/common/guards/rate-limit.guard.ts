import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
} from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants.js';
import { Reflector } from '@nestjs/core';
import { normalizeIp } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { RequestSessionsService } from '../../auth/services/request-sessions.service.js';
import type { Origins } from '../../origins/origins.interface.js';
import type { User } from '../../users/entities/user.entity.js';
import { RATE_LIMITED_USAGE } from '../decorators/rate-limit.decorator.js';
import { TooManyRequestsException } from '../exceptions/rate-limits/too-many-requests.exception.js';
import { isApiRequest } from '../is-api-request.js';
import {
  RateLimitCounter,
  type RateLimitState,
} from '../rate-limits/rate-limit-counter.js';
import type {
  RateLimitedUsage,
  RateLimitName,
  RateLimits,
} from '../rate-limits/rate-limits.js';
import { AdminGuard } from './admin.guard.js';
import { isForeignWrite } from './origin.guard.js';
import { type AuthenticatedRequest, SessionGuard } from './session.guard.js';

const SESSION_GUARDS: ReadonlySet<unknown> = new Set([
  SessionGuard,
  AdminGuard,
]);

export function requiresSession(
  reflector: Reflector,
  targets: Parameters<Reflector['get']>[1][],
): boolean {
  return targets.some((target) =>
    reflector
      .get<unknown[] | undefined>(GUARDS_METADATA, target)
      ?.some((guard) => SESSION_GUARDS.has(guard)),
  );
}

function addressOf(request: Request): string {
  return normalizeIp(request.ip ?? '');
}

function refuse(response: Response, { resetSeconds }: RateLimitState): never {
  response.setHeader('Retry-After', resetSeconds);
  throw new TooManyRequestsException();
}

function count(
  counter: RateLimitCounter,
  response: Response,
  name: RateLimitName,
  key: string,
  suffix = '',
): void {
  const state = counter.hit(name, key);
  if (state.isExceeded) {
    refuse(response, state);
  }
  response.setHeader(`X-RateLimit-Limit${suffix}`, state.limit);
  response.setHeader(`X-RateLimit-Remaining${suffix}`, state.remaining);
  response.setHeader(`X-RateLimit-Reset${suffix}`, state.resetSeconds);
}

@Injectable()
export class ApiRateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly counter: RateLimitCounter,
    private readonly sessions: RequestSessionsService,
    @Inject('Origins') private readonly origins: Origins,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const request = http.getRequest<AuthenticatedRequest>();
    if (!isApiRequest(request)) {
      return true;
    }
    const response = http.getResponse<Response>();
    const countsByAccount =
      !isForeignWrite(request, this.origins.app) &&
      requiresSession(this.reflector, [
        context.getHandler(),
        context.getClass(),
      ]);
    const account = countsByAccount
      ? await this.findAccount(request, response)
      : null;
    if (account) {
      request.account = account;
      count(this.counter, response, 'apiAccount', String(account.id));
    } else {
      count(this.counter, response, 'apiAddress', addressOf(request));
    }
    return true;
  }

  private async findAccount(
    request: AuthenticatedRequest,
    response: Response,
  ): Promise<User | null> {
    const session = await this.sessions.read(request);
    if (!session) {
      return null;
    }
    const exceeded = this.counter.findExceeded(
      'apiAccount',
      String(session.accountId),
    );
    if (exceeded) {
      refuse(response, exceeded);
    }
    return this.sessions.findAccount(session);
  }
}

@Injectable()
export class UsageRateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly counter: RateLimitCounter,
    @Inject('RateLimits') private readonly limits: RateLimits,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const usage = this.reflector.getAllAndOverride<
      RateLimitedUsage | undefined
    >(RATE_LIMITED_USAGE, [context.getHandler(), context.getClass()]);
    if (!usage) {
      return true;
    }
    const http = context.switchToHttp();
    const request = http.getRequest<AuthenticatedRequest>();
    const key =
      this.limits[usage].by === 'address'
        ? addressOf(request)
        : request.account?.id;
    if (key !== undefined) {
      const response = http.getResponse<Response>();
      count(this.counter, response, usage, String(key), `-${usage}`);
    }
    return true;
  }
}
