import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ACCESS_TOKEN_COOKIE,
  OAUTH_STATE_COOKIE,
  REFRESH_TOKEN_COOKIE,
} from '../session-cookies.js';

type SessionTokenType = 'access' | 'refresh';

type TokenType = SessionTokenType | 'oauth-state';

export interface Session {
  accountId: number;
  version: number;
}

export interface PendingSignIn {
  state: string;
  codeVerifier: string;
  redirectUrl: string;
}

const ALGORITHM = 'HS256';

const LIFETIMES: Record<TokenType, number> = {
  access: ACCESS_TOKEN_COOKIE.lifetimeSeconds,
  refresh: REFRESH_TOKEN_COOKIE.lifetimeSeconds,
  'oauth-state': OAUTH_STATE_COOKIE.lifetimeSeconds,
};

@Injectable()
export class SessionTokensService {
  private readonly secrets: Record<TokenType, string>;

  constructor(
    private readonly jwtService: JwtService,
    config: ConfigService,
  ) {
    const accessSecret = config.getOrThrow<string>('JWT_ACCESS_SECRET');
    this.secrets = {
      access: accessSecret,
      refresh: config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      'oauth-state': accessSecret,
    };
  }

  signSession(
    type: SessionTokenType,
    { accountId, version }: Session,
  ): Promise<string> {
    return this.sign(type, { sub: String(accountId), version });
  }

  async readSession(
    type: SessionTokenType,
    token: string | undefined,
  ): Promise<Session | null> {
    const payload = await this.verify(type, token);
    if (!payload) {
      return null;
    }
    const { sub, version } = payload;
    return typeof sub === 'string' &&
      /^[1-9]\d{0,9}$/.test(sub) &&
      typeof version === 'number' &&
      Number.isSafeInteger(version) &&
      version >= 0
      ? { accountId: Number(sub), version }
      : null;
  }

  signPendingSignIn(pending: PendingSignIn): Promise<string> {
    return this.sign('oauth-state', { ...pending });
  }

  async readPendingSignIn(
    token: string | undefined,
  ): Promise<(PendingSignIn & { expiresAt: number }) | null> {
    const payload = await this.verify('oauth-state', token);
    if (!payload) {
      return null;
    }
    const { state, codeVerifier, redirectUrl, exp } = payload;
    return typeof state === 'string' &&
      typeof codeVerifier === 'string' &&
      typeof redirectUrl === 'string' &&
      typeof exp === 'number'
      ? { state, codeVerifier, redirectUrl, expiresAt: exp * 1000 }
      : null;
  }

  private sign(type: TokenType, payload: object): Promise<string> {
    return this.jwtService.signAsync(
      { ...payload, type },
      {
        secret: this.secrets[type],
        algorithm: ALGORITHM,
        expiresIn: LIFETIMES[type],
      },
    );
  }

  private async verify(
    type: TokenType,
    token: string | undefined,
  ): Promise<Record<string, unknown> | null> {
    if (!token) {
      return null;
    }
    try {
      const payload = await this.jwtService.verifyAsync<
        Record<string, unknown>
      >(token, { secret: this.secrets[type], algorithms: [ALGORITHM] });
      return payload.type === type ? payload : null;
    } catch {
      return null;
    }
  }
}
