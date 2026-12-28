import type { Request, Response } from 'express';
import {
  PUBLIC_ID_PATTERN,
  RESERVED_USERNAMES,
} from '../common/variables.global.js';
import { createHostRouter } from './host-router.js';
import type { Origins } from './origins.interface.js';

const ORIGINS: Origins = {
  appName: 'Example',
  isProduction: false,
  app: new URL('http://app.localhost:5173'),
  site: new URL('http://localhost:3000'),
  projects: new URL('http://projects.localhost:3000'),
};
const PUBLIC_ID = 'abcdefgh12345678';

const ONE_DOMAIN: Origins = {
  appName: 'Example',
  isProduction: true,
  app: new URL('https://app.example.test'),
  site: new URL('https://example.test'),
  projects: new URL('https://example.test'),
};

function route(
  host: string | undefined,
  url: string,
  origins = ORIGINS,
): string | number {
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
  void createHostRouter(origins)(request, response, () => undefined);
  return status === 200 ? request.url : status;
}

describe('createHostRouter', () => {
  it('sends each host to its own routes', () => {
    expect(route('app.localhost:3000', '/api/health')).toBe('/api/health');
    expect(route('localhost:3000', '/demo')).toBe('/_site/demo');
    expect(route('LOCALHOST', '/demo')).toBe('/_site/demo');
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
    'evilapp.localhost:3000',
    'localhost.example.org',
  ])('answers 404 to the unknown host %j', (host) => {
    expect(route(host, '/api/health')).toBe(404);
  });

  it('never exposes the internal routes or the API of another role', () => {
    expect(route('app.localhost:3000', '/_site/demo')).toBe(404);
    expect(route('app.localhost:3000', `/_projects/${PUBLIC_ID}/`)).toBe(404);
    expect(route('localhost:3000', '/api/health')).toBe('/_site/api/health');
  });

  it('refuses a target that is not a path', () => {
    expect(route('localhost:3000', 'http://localhost/api/health')).toBe(404);
  });
});

describe('createHostRouter and search engines', () => {
  function robotsTag(
    host: string,
    url: string,
    origins: Origins,
  ): string | undefined {
    let tag: string | undefined;
    const request = { headers: { host }, url, method: 'GET' } as Request;
    const response = {
      setHeader: (name: string, value: string) => {
        if (name === 'X-Robots-Tag') {
          tag = value;
        }
        return response;
      },
      removeHeader: () => response,
      status: () => response,
      json: () => response,
    } as unknown as Response;
    void createHostRouter(origins)(request, response, () => undefined);
    return tag;
  }

  const production = { ...ORIGINS, isProduction: true };

  it.each([
    ['the application', 'app.localhost:5173', '/api/health'],
    ['the application off its API', 'app.localhost:5173', '/'],
    ['a project', `${PUBLIC_ID}.projects.localhost:3000`, '/'],
    ['an unknown host', 'example.org', '/'],
  ])('always keeps %s out of them', (_name, host, url) => {
    expect(robotsTag(host, url, ORIGINS)).toBe('noindex, nofollow');
    expect(robotsTag(host, url, production)).toBe('noindex, nofollow');
  });

  it('lets them index the site in production only', () => {
    expect(robotsTag('localhost:3000', '/demo', ORIGINS)).toBe(
      'noindex, nofollow',
    );
    expect(robotsTag('localhost:3000', '/demo', production)).toBeUndefined();
  });
});

describe('createHostRouter with a single domain', () => {
  const at = (host: string, url = '/') => route(host, url, ONE_DOMAIN);

  it('serves the site, the application and projects of the same domain', () => {
    expect(at('example.test', '/demo')).toBe('/_site/demo');
    expect(at('app.example.test', '/api/health')).toBe('/api/health');
    expect(at(`${PUBLIC_ID}.example.test`, '/a.js')).toBe(
      `/_projects/${PUBLIC_ID}/a.js`,
    );
    expect(at(`${PUBLIC_ID.toUpperCase()}.EXAMPLE.test:443`)).toBe(
      `/_projects/${PUBLIC_ID}/`,
    );
  });

  it('never reads the application as a project', () => {
    expect(at('app.example.test', '/')).toBe(404);
    expect(at('app.example.test', '/index.html')).toBe(404);
    expect(at('app.example.test', `/_projects/${PUBLIC_ID}/`)).toBe(404);
  });

  it('keeps the application first even if its name reads as a project', () => {
    const origins = {
      ...ONE_DOMAIN,
      app: new URL(`https://${PUBLIC_ID}.example.test`),
    };
    expect(route(`${PUBLIC_ID}.example.test`, '/', origins)).toBe(404);
  });

  it.each([...RESERVED_USERNAMES].filter((name) => name !== 'app'))(
    'answers 404 to the reserved subdomain %s',
    (name) => {
      expect(PUBLIC_ID_PATTERN.test(name)).toBe(false);
      expect(at(`${name}.example.test`)).toBe(404);
      expect(at(`${name}.example.test`, '/api/health')).toBe(404);
    },
  );

  it.each([
    'other.test',
    `a.${PUBLIC_ID}.example.test`,
    `${PUBLIC_ID}.other.test`,
    `${PUBLIC_ID}example.test`,
    'sibling.example.test',
    'example.test.',
  ])('answers 404 to the unknown host %j', (host) => {
    expect(at(host)).toBe(404);
  });
});

describe('createHostRouter and HTTPS', () => {
  function transportPolicy(
    host: string,
    url: string,
    origins: Origins,
  ): string | undefined {
    const headers = new Map<string, string>();
    const request = { headers: { host }, url, method: 'GET' } as Request;
    const response = {
      setHeader: (name: string, value: string) => {
        headers.set(name, value);
        return response;
      },
      removeHeader: () => response,
      status: () => response,
      json: () => response,
    } as unknown as Response;
    void createHostRouter(origins)(request, response, () => undefined);
    return headers.get('Strict-Transport-Security');
  }

  it.each([
    ['the site', 'example.test', '/demo'],
    ['a project', `${PUBLIC_ID}.example.test`, '/'],
    ['an unknown host', 'other.test', '/'],
    ['the application off its API', 'app.example.test', '/'],
  ])('asks browsers to stay on HTTPS for %s', (_name, host, url) => {
    expect(transportPolicy(host, url, ONE_DOMAIN)).toBe('max-age=31536000');
  });

  it('leaves the application API its own policy', () => {
    expect(transportPolicy('app.example.test', '/api/health', ONE_DOMAIN)).toBe(
      'max-age=31536000; includeSubDomains',
    );
  });

  it.each([
    ['the site', 'localhost:3000', '/demo'],
    ['a project', `${PUBLIC_ID}.projects.localhost:3000`, '/'],
    ['an unknown host', 'example.org', '/'],
  ])('asks nothing over HTTP for %s', (_name, host, url) => {
    expect(transportPolicy(host, url, ORIGINS)).toBeUndefined();
  });
});
