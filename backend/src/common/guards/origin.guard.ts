import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import type { Origins } from '../../origins/origins.interface.js';
import { ForbiddenOriginException } from '../exceptions/auth/forbidden-origin.exception.js';
import { isApiRequest } from '../is-api-request.js';

const READ_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

@Injectable()
export class OriginGuard implements CanActivate {
  constructor(@Inject('Origins') private readonly origins: Origins) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (
      !isApiRequest(request) ||
      READ_METHODS.has(request.method) ||
      request.headers.origin === this.origins.app.origin
    ) {
      return true;
    }
    throw new ForbiddenOriginException();
  }
}
