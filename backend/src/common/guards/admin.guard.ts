import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { AdminRouteNotFoundException } from '../exceptions/admin/admin-route-not-found.exception.js';
import { InvalidSessionException } from '../exceptions/auth/invalid-session.exception.js';
import { type AuthenticatedRequest, SessionGuard } from './session.guard.js';

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly sessionGuard: SessionGuard) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    try {
      await this.sessionGuard.canActivate(context);
    } catch (error) {
      if (!(error instanceof InvalidSessionException)) {
        throw error;
      }
    }
    if (request.account?.role !== 'admin') {
      throw new AdminRouteNotFoundException(
        request.method,
        request.originalUrl,
      );
    }
    return true;
  }
}
