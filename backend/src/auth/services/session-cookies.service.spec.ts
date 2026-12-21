import type { Request, Response } from 'express';
import type { Origins } from '../../origins/origins.interface.js';
import {
  ACCESS_TOKEN_COOKIE,
  OAUTH_STATE_COOKIE,
  REFRESH_TOKEN_COOKIE,
} from '../session-cookies.js';
import { SessionCookiesService } from './session-cookies.service.js';

const COOKIES = [ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE, OAUTH_STATE_COOKIE];

describe('SessionCookiesService', () => {
  it.each([
    [true, 'https://app.example.com', true],
    [true, 'http://localhost:5173', true],
    [false, 'https://app.example.com', true],
    [false, 'http://localhost:5173', false],
  ])(
    'with production=%s on %s, prefixes and secures together: %s',
    (isProduction, app, secure) => {
      const service = new SessionCookiesService({
        isProduction,
        app: new URL(app),
      } as Origins);
      const written: [string, unknown][] = [];
      const response = {
        cookie: (name: string, _value: string, options: unknown) =>
          written.push([name, options]),
        clearCookie: (name: string, options: unknown) =>
          written.push([name, options]),
      } as unknown as Response;
      const options = {
        httpOnly: true,
        sameSite: 'lax',
        secure,
        path: '/',
      };

      for (const cookie of COOKIES) {
        const name = secure ? `__Host-${cookie.name}` : cookie.name;
        written.length = 0;
        service.set(response, cookie, 'value');
        service.clear(response, cookie);
        expect(written).toStrictEqual([
          [name, { ...options, maxAge: cookie.lifetimeSeconds * 1000 }],
          [name, options],
        ]);

        const read = (cookies: Record<string, unknown>) =>
          service.read({ cookies } as unknown as Request, cookie);
        const other = secure ? cookie.name : `__Host-${cookie.name}`;
        expect(read({ [other]: 'other', [name]: 'own' })).toBe('own');
        expect(read({ [other]: 'other' })).toBeUndefined();
        expect(read({ [name]: { not: 'a string' } })).toBeUndefined();
      }
    },
  );
});
