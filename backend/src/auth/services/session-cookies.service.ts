import { Inject, Injectable } from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import type { Origins } from '../../origins/origins.interface.js';
import type { SessionCookie } from '../session-cookies.js';

const HOST_PREFIX = '__Host-';

@Injectable()
export class SessionCookiesService {
  private readonly isSecure: boolean;

  constructor(@Inject('Origins') origins: Origins) {
    this.isSecure = origins.isProduction || origins.app.protocol === 'https:';
  }

  read(request: Request, cookie: SessionCookie): string | undefined {
    const cookies = request.cookies as Record<string, unknown>;
    const value = cookies[this.nameOf(cookie)];
    return typeof value === 'string' ? value : undefined;
  }

  set(response: Response, cookie: SessionCookie, value: string): void {
    response.cookie(this.nameOf(cookie), value, {
      ...this.options(),
      maxAge: cookie.lifetimeSeconds * 1000,
    });
  }

  clear(response: Response, cookie: SessionCookie): void {
    response.clearCookie(this.nameOf(cookie), this.options());
  }

  private nameOf({ name }: SessionCookie): string {
    return this.isSecure ? `${HOST_PREFIX}${name}` : name;
  }

  private options(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.isSecure,
      path: '/',
    };
  }
}
