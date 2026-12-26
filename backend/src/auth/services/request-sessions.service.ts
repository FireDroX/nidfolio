import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import type { User } from '../../users/entities/user.entity.js';
import { UsersService } from '../../users/services/users.service.js';
import { ACCESS_TOKEN_COOKIE } from '../session-cookies.js';
import { SessionCookiesService } from './session-cookies.service.js';
import {
  type Session,
  SessionTokensService,
} from './session-tokens.service.js';

export const MAX_REFUSED_SESSIONS = 10_000;

@Injectable()
export class RequestSessionsService {
  private readonly refused = new Map<string, number>();

  constructor(
    private readonly sessionCookies: SessionCookiesService,
    private readonly sessionTokens: SessionTokensService,
    private readonly usersService: UsersService,
  ) {}

  read(request: Request): Promise<Session | null> {
    return this.sessionTokens.readSession(
      'access',
      this.sessionCookies.read(request, ACCESS_TOKEN_COOKIE),
    );
  }

  async findAccount({ accountId, version }: Session): Promise<User | null> {
    const key = `${accountId}:${version}`;
    if ((this.refused.get(key) ?? 0) > performance.now()) {
      return null;
    }
    const account = await this.usersService.findBySession(accountId, version);
    if (!account) {
      this.rememberRefused(key);
    }
    return account;
  }

  private rememberRefused(key: string): void {
    const now = performance.now();
    this.refused.delete(key);
    for (const [oldest, expiresAt] of this.refused) {
      if (expiresAt > now && this.refused.size < MAX_REFUSED_SESSIONS) {
        break;
      }
      this.refused.delete(oldest);
    }
    this.refused.set(key, now + ACCESS_TOKEN_COOKIE.lifetimeSeconds * 1000);
  }
}
