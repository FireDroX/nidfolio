import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { SessionCookiesService } from '../../auth/services/session-cookies.service.js';
import { SessionTokensService } from '../../auth/services/session-tokens.service.js';
import { ACCESS_TOKEN_COOKIE } from '../../auth/session-cookies.js';
import type { User } from '../../users/entities/user.entity.js';
import { UsersService } from '../../users/services/users.service.js';
import { InvalidSessionException } from '../exceptions/auth/invalid-session.exception.js';

export interface AuthenticatedRequest extends Request {
  account?: User;
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly sessionCookies: SessionCookiesService,
    private readonly sessionTokens: SessionTokensService,
    private readonly usersService: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const session = await this.sessionTokens.readSession(
      'access',
      this.sessionCookies.read(request, ACCESS_TOKEN_COOKIE),
    );
    const account =
      session === null
        ? null
        : await this.usersService.findBySession(
            session.accountId,
            session.version,
          );
    if (!account) {
      throw new InvalidSessionException();
    }
    request.account = account;
    return true;
  }
}
