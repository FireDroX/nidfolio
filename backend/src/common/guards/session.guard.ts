import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { RequestSessionsService } from '../../auth/services/request-sessions.service.js';
import type { User } from '../../users/entities/user.entity.js';
import { InvalidSessionException } from '../exceptions/auth/invalid-session.exception.js';

export interface AuthenticatedRequest extends Request {
  account?: User;
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly sessions: RequestSessionsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (request.account) {
      return true;
    }
    const session = await this.sessions.read(request);
    const account =
      session === null ? null : await this.sessions.findAccount(session);
    if (!account) {
      throw new InvalidSessionException();
    }
    request.account = account;
    return true;
  }
}
