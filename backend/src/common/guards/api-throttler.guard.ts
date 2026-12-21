import { ExecutionContext, Injectable } from '@nestjs/common';
import {
  ThrottlerGuard,
  ThrottlerModuleOptions,
  ThrottlerRequest,
} from '@nestjs/throttler';
import type { Request } from 'express';
import { SIGN_IN_RATE_LIMIT } from '../decorators/sign-in-rate-limit.decorator.js';
import { isApiRequest } from '../is-api-request.js';

export const RATE_LIMITS: ThrottlerModuleOptions = {
  errorMessage: 'Too many requests',
  throttlers: [
    { name: 'default', ttl: 60_000, limit: 300 },
    { name: SIGN_IN_RATE_LIMIT, ttl: 60_000, limit: 20 },
  ],
};

@Injectable()
export class ApiThrottlerGuard extends ThrottlerGuard {
  protected shouldSkip(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    return Promise.resolve(!isApiRequest(request));
  }

  protected handleRequest(props: ThrottlerRequest): Promise<boolean> {
    const skipped =
      props.throttler.name === SIGN_IN_RATE_LIMIT &&
      !this.reflector.get<boolean>(
        SIGN_IN_RATE_LIMIT,
        props.context.getHandler(),
      );
    return skipped ? Promise.resolve(true) : super.handleRequest(props);
  }

  protected generateKey(
    _context: ExecutionContext,
    tracker: string,
    throttlerName: string,
  ): string {
    return `${throttlerName}:${tracker}`;
  }
}
