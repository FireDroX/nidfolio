import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Origins } from '../../origins/origins.interface.js';
import { RequireSiteOrigin } from '../decorators/site-origin.decorator.js';
import { OriginGuard } from './origin.guard.js';

const APP = 'https://app.example.com';
const SITE = 'https://example.com';

describe('OriginGuard', () => {
  const guard = new OriginGuard(new Reflector(), {
    app: new URL(APP),
    site: new URL(SITE),
  } as Origins);
  const record = () => {};
  RequireSiteOrigin()(record, 'record', { value: record });
  const allows = (
    method: string,
    url: string,
    origin?: string,
    handler: () => void = () => {},
  ) =>
    guard.canActivate({
      getHandler: () => handler,
      switchToHttp: () => ({
        getRequest: () => ({ method, url, headers: { origin } }),
      }),
    } as unknown as ExecutionContext);

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])(
    'requires the origin of the application on %s',
    (method) => {
      expect(allows(method, '/api/x', APP)).toBe(true);
      for (const origin of [
        undefined,
        '',
        'null',
        'https://evil.example.com',
        'https://example.com',
        'https://a.app.example.com',
        'https://app.example.com:8443',
        'http://app.example.com',
        `${APP}.evil.com`,
        `${APP}/`,
      ]) {
        expect(() => allows(method, '/api/x', origin)).toThrow(
          ForbiddenException,
        );
      }
    },
  );

  it.each(['GET', 'HEAD', 'OPTIONS'])('lets %s through', (method) => {
    expect(allows(method, '/api/x')).toBe(true);
  });

  it.each(['/_site/demo', '/_projects/abcdefgh12345678/'])(
    'ignores %s, which is not the API',
    (url) => {
      expect(allows('POST', url)).toBe(true);
    },
  );

  it('requires the origin of the portfolios on a route that asks for it', () => {
    const write = (origin?: string) =>
      allows('POST', '/_site/_views/demo', origin, record);
    expect(write(SITE)).toBe(true);
    for (const origin of [undefined, 'null', APP, 'https://evil.example']) {
      expect(() => write(origin)).toThrow(ForbiddenException);
    }
  });
});
