import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { Origins } from '../../origins/origins.interface.js';
import { REQUIRED_SITE_ORIGIN } from '../decorators/site-origin.decorator.js';
import { ForbiddenOriginException } from '../exceptions/auth/forbidden-origin.exception.js';
import { isApiRequest } from '../is-api-request.js';

const READ_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

export function isForeignWrite(request: Request, expected: URL): boolean {
  return (
    !READ_METHODS.has(request.method) &&
    request.headers.origin !== expected.origin
  );
}

@Injectable()
export class OriginGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject('Origins') private readonly origins: Origins,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const isSiteRoute = this.reflector.get<boolean | undefined>(
      REQUIRED_SITE_ORIGIN,
      context.getHandler(),
    );
    if (!isSiteRoute && !isApiRequest(request)) {
      return true;
    }
    const expected = isSiteRoute ? this.origins.site : this.origins.app;
    if (isForeignWrite(request, expected)) {
      throw new ForbiddenOriginException();
    }
    return true;
  }
}
