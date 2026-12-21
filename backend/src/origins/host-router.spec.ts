import type { Request, Response } from 'express';
import { createHostRouter } from './host-router.js';
import type { Origins } from './origins.interface.js';

const ORIGINS: Origins = {
  appName: 'Example',
  isProduction: false,
  app: new URL('http://localhost:5173'),
  site: new URL('http://site.localhost:3000'),
  projects: new URL('http://projects.localhost:3000'),
};
const PUBLIC_ID = 'abcdefgh12345678';

function route(host: string | undefined, url: string): string | number {
  let status = 200;
  const request = { headers: { host }, url, method: 'GET' } as Request;
  const response = {
    setHeader: () => response,
    removeHeader: () => response,
    status: (code: number) => {
      status = code;
      return response;
    },
    json: () => response,
  } as unknown as Response;
  void createHostRouter(ORIGINS)(request, response, () => undefined);
  return status === 200 ? request.url : status;
}

describe('createHostRouter', () => {
  it('sends each host to its own routes', () => {
    expect(route('localhost:3000', '/api/health')).toBe('/api/health');
    expect(route('site.localhost:3000', '/demo')).toBe('/_site/demo');
    expect(route('SITE.localhost', '/demo')).toBe('/_site/demo');
    expect(route(`${PUBLIC_ID}.projects.localhost:3000`, '/a.js')).toBe(
      `/_projects/${PUBLIC_ID}/a.js`,
    );
  });

  it.each([
    undefined,
    '',
    'example.org',
    '127.0.0.1:3000',
    'projects.localhost:3000',
    'short.projects.localhost:3000',
    `a.${PUBLIC_ID}.projects.localhost:3000`,
    'evilsite.localhost:3000',
    'site.localhost.example.org',
  ])('answers 404 to the unknown host %j', (host) => {
    expect(route(host, '/api/health')).toBe(404);
  });

  it('never exposes the internal routes or the API of another role', () => {
    expect(route('localhost:3000', '/_site/demo')).toBe(404);
    expect(route('localhost:3000', `/_projects/${PUBLIC_ID}/`)).toBe(404);
    expect(route('site.localhost:3000', '/api/health')).toBe(
      '/_site/api/health',
    );
  });

  it('refuses a target that is not a path', () => {
    expect(route('site.localhost:3000', 'http://localhost/api/health')).toBe(
      404,
    );
  });
});
