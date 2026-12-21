import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import type { Origins } from '../../origins/origins.interface.js';
import { OriginGuard } from './origin.guard.js';

const APP = 'https://app.example.com';

describe('OriginGuard', () => {
  const guard = new OriginGuard({ app: new URL(APP) } as Origins);
  const allows = (method: string, url: string, origin?: string) =>
    guard.canActivate({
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
});
