import type { NestExpressApplication } from '@nestjs/platform-express';
import { readFile } from 'node:fs/promises';
import request from 'supertest';
import { PreviewsService } from '../../src/previews/services/previews.service.js';
import { User } from '../../src/users/entities/user.entity.js';
import { createTestApp } from '../support/create-test-app.js';
import {
  APP,
  APP_HOST,
  type Method,
  openSecurityApp,
  projectHost,
  type SecurityApp,
  type Site,
  SITE,
  SITE_HOST,
} from './support/security-app.js';

const UNKNOWN_TOKEN = 'a'.repeat(43);
const UNKNOWN_PROJECT = 'a'.repeat(16);
const VOLATILE = new Set([
  'date',
  'etag',
  'last-modified',
  'content-length',
  'transfer-encoding',
  'connection',
  'keep-alive',
  'retry-after',
]);
const JSON_TYPE = 'application/json; charset=utf-8';
const HTML_TYPE = 'text/html; charset=utf-8';
const NOINDEX = { 'x-robots-tag': 'noindex, nofollow' };

const APPLICATION = {
  ...NOINDEX,
  'content-security-policy':
    "default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self' data:;object-src 'none';script-src 'self';script-src-attr 'none';style-src 'self' https: 'unsafe-inline';upgrade-insecure-requests",
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
  'origin-agent-cluster': '?1',
  'referrer-policy': 'no-referrer',
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'x-dns-prefetch-control': 'off',
  'x-download-options': 'noopen',
  'x-frame-options': 'SAMEORIGIN',
  'x-permitted-cross-domain-policies': 'none',
  'x-xss-protection': '0',
};

function portfolioPolicy({ nonce = false, frame = "'none'" } = {}): string {
  const style = nonce ? "style-src 'self' 'nonce-<nonce>'" : "style-src 'self'";
  return `default-src 'none'; script-src 'self'; ${style}; img-src 'self'; font-src 'self'; connect-src 'self'; frame-src ${frame}; form-action 'none'; base-uri 'none'; frame-ancestors http://app.localhost:5173`;
}

function portfolio(policy: { nonce?: boolean; frame?: string } = {}) {
  return {
    'content-security-policy': portfolioPolicy(policy),
    'cross-origin-opener-policy': 'same-origin',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'x-content-type-options': 'nosniff',
  };
}

function projectPolicy(origin: string, ancestors: string): string {
  return `default-src ${origin} data: blob: 'unsafe-inline' 'unsafe-eval'; object-src 'none'; base-uri ${origin}; form-action ${origin}; frame-ancestors ${ancestors}; sandbox allow-scripts allow-forms allow-modals allow-pointer-lock`;
}

function projectFile(origin: string, ancestors = SITE) {
  return {
    ...NOINDEX,
    'content-security-policy': projectPolicy(origin, ancestors),
    'permissions-policy':
      'camera=(), microphone=(), geolocation=(), clipboard-read=(), clipboard-write=(), display-capture=(), usb=(), serial=(), hid=(), bluetooth=(), midi=(), payment=()',
    'access-control-allow-origin': '*',
    'x-dns-prefetch-control': 'off',
    'origin-agent-cluster': '?1',
    'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff',
    'cache-control': 'no-cache',
    vary: 'Sec-Fetch-Dest',
  };
}

const ALLOWLIST = { 'connection-allowlist': '(response-origin)' };

const REFUSED_FILE = {
  ...NOINDEX,
  'cache-control': 'no-store',
  'content-security-policy': "default-src 'none'",
  'x-content-type-options': 'nosniff',
  'content-type': 'text/plain; charset=utf-8',
  vary: 'Sec-Fetch-Dest',
};

const PREVIEW_ONLY = {
  ...NOINDEX,
  'cache-control': 'no-store',
  'referrer-policy': 'no-referrer',
};

interface Case {
  send: () => request.Test;
  status: number;
  headers: Record<string, unknown>;
  nonce?: true;
}

type Cases = Record<string, () => Case>;

const NGINX = new URL('../../../frontend/nginx.conf', import.meta.url);

describe('headers of the dashboard image', () => {
  const sent = (config: string, header: string) =>
    config.split(`\n    add_header ${header} always;\n`).length - 1;

  it('limits its pages to itself, the preview and Turnstile', async () => {
    const config = await readFile(NGINX, 'utf8');
    expect(/set \$content_policy "([^"]*)";/.exec(config)?.[1]).toBe(
      "default-src 'none'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; font-src 'self'; connect-src 'self'; frame-src ${SITE_ORIGIN} https://challenges.cloudflare.com; form-action 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'",
    );
    expect(sent(config, 'Content-Security-Policy $content_policy')).toBe(2);
    expect(config.match(/add_header Content-Security-Policy/g)).toHaveLength(2);
  });

  it('asks browsers to stay on HTTPS only behind an HTTPS proxy', async () => {
    const config = await readFile(NGINX, 'utf8');
    expect(config).toContain(
      "map $forwarded_proto $transport_policy {\n  default '';\n  https 'max-age=31536000';\n}",
    );
    expect(sent(config, 'Strict-Transport-Security $transport_policy')).toBe(2);
  });
});

describe('security headers', () => {
  let security: SecurityApp;
  let production: NestExpressApplication;
  let singleDomain: NestExpressApplication;
  let site: Site;
  let previewBase: string;
  let temporaryId: string;
  let productionPreview: string;

  function call(
    method: Method,
    url: string,
    host: string,
    target = security.app,
  ): request.Test {
    return request(target.getHttpServer())
      [method](url)
      .set('Host', host)
      .set('X-Forwarded-For', security.nextIp())
      .buffer(true);
  }

  function headersOf({ headers }: request.Response): Record<string, unknown> {
    return Object.fromEntries(
      Object.entries(headers as Record<string, unknown>).filter(
        ([name]) => !VOLATILE.has(name) && !name.startsWith('x-ratelimit-'),
      ),
    );
  }

  function readNonce(response: request.Response): string {
    const policy = response.headers['content-security-policy'];
    return /'nonce-([^']+)'/.exec(policy)![1];
  }

  async function answer({ send, status, headers, nonce }: Case) {
    const response = await send();
    expect(response.status).toBe(status);
    const received = headersOf(response);
    if (nonce) {
      const value = readNonce(response);
      expect(value).toMatch(/^[A-Za-z0-9+/_-]{16,}={0,2}$/);
      expect(response.text.split(value)).toHaveLength(2);
      expect(readNonce(await send())).not.toBe(value);
      received['content-security-policy'] = String(
        received['content-security-policy'],
      ).replace(value, '<nonce>');
    }
    expect(received).toEqual(headers);
  }

  function cookieShape(cookie: string): string {
    return cookie
      .replace(/^(\w+)=[^;]+/, '$1=<token>')
      .replace(/Expires=[^;]+/, 'Expires=<date>');
  }

  const applicationCases: Cases = {
    'a 200': () => ({
      send: () => call('get', '/api/health', APP_HOST),
      status: 200,
      headers: { ...APPLICATION, 'content-type': JSON_TYPE },
    }),
    'the account of a session': () => ({
      send: () =>
        call('get', '/api/auth/me', APP_HOST).set('Cookie', site.cookie),
      status: 200,
      headers: {
        ...APPLICATION,
        'content-type': JSON_TYPE,
        'cache-control': 'no-store',
      },
    }),
    'a 401': () => ({
      send: () => call('get', '/api/auth/me', APP_HOST),
      status: 401,
      headers: {
        ...APPLICATION,
        'content-type': JSON_TYPE,
        'cache-control': 'no-store',
      },
    }),
    'a 403': () => ({
      send: () => call('post', '/api/portfolio', APP_HOST).set('Origin', SITE),
      status: 403,
      headers: {
        ...APPLICATION,
        'content-type': JSON_TYPE,
        'cache-control': 'no-store',
      },
    }),
    'a 404': () => ({
      send: () => call('get', '/api/nothing', APP_HOST),
      status: 404,
      headers: { ...APPLICATION, 'content-type': JSON_TYPE },
    }),
  };

  function siteCases(
    target: () => NestExpressApplication,
    robots: Record<string, string>,
    assetCache: { versioned: string; unversioned: string },
  ): Cases {
    const get = (url: string) => () => call('get', url, SITE_HOST, target());
    const page = (
      url: string,
      headers: Record<string, unknown>,
      nonce?: true,
    ): Case => ({
      send: get(url),
      status: 200,
      headers: { ...robots, ...headers },
      nonce,
    });
    const html = {
      'content-type': HTML_TYPE,
      'content-language': 'fr',
      'cache-control': 'no-cache',
    };
    const asset = (url: string, type: string, cache: string): Case =>
      page(url, {
        ...portfolio(),
        'content-type': type,
        'cache-control': cache,
        'accept-ranges': 'bytes',
      });
    const image = (url: string, type: string): Case =>
      page(url, {
        ...portfolio(),
        'content-type': type,
        'cache-control': 'no-cache',
      });

    return {
      'the home of a portfolio': () =>
        page(
          `/${site.username}`,
          { ...portfolio({ nonce: true }), ...html },
          true,
        ),
      'a project page, framing exactly that project': () =>
        page(
          `/${site.username}/projects/game`,
          {
            ...portfolio({
              nonce: true,
              frame: `http://${projectHost(site.game)}`,
            }),
            ...html,
          },
          true,
        ),
      'a project page without files, framing nothing': () =>
        page(
          `/${site.username}/projects/linked`,
          { ...portfolio({ nonce: true }), ...html },
          true,
        ),
      'the full page of a project, framing exactly that project': () =>
        page(`/${site.username}/projects/game/play`, {
          ...portfolio({ frame: `http://${projectHost(site.game)}` }),
          ...html,
        }),
      'the landing page, framing only itself': () =>
        page('/', {
          ...portfolio({ frame: "'self'" }),
          ...html,
          vary: 'Accept-Language',
        }),
      'a legal page': () =>
        page('/legal', { ...portfolio(), ...html, vary: 'Accept-Language' }),
      'a missing page': () => ({
        send: get('/nobody-here'),
        status: 404,
        headers: {
          ...robots,
          ...portfolio(),
          ...html,
          'cache-control': 'no-store',
        },
      }),
      'robots.txt': () =>
        page('/robots.txt', {
          ...portfolio(),
          'content-type': 'text/plain; charset=utf-8',
          'cache-control': 'no-cache',
        }),
      'a sitemap file': () =>
        page('/sitemap-1.xml', {
          ...portfolio(),
          'content-type': 'application/xml; charset=utf-8',
          'content-encoding': 'gzip',
          'cache-control': 'no-cache',
          vary: 'Accept-Encoding',
        }),
      'a platform style sheet': () =>
        asset(
          '/assets/platform/components.css',
          'text/css; charset=utf-8',
          assetCache.unversioned,
        ),
      'a versioned platform script': () =>
        asset(
          '/assets/platform/views.js?v=1',
          'text/javascript; charset=utf-8',
          assetCache.versioned,
        ),
      'a template style sheet': () =>
        asset(
          '/assets/templates/signature/style.css',
          'text/css; charset=utf-8',
          assetCache.unversioned,
        ),
      'an avatar': () =>
        image(`/assets/portfolios/${site.username}/avatar`, 'image/png'),
      'a project image': () =>
        image(`/assets/projects/${site.game}/image`, 'image/webp'),
      'a share image': () =>
        image(`/assets/portfolios/${site.username}/share.jpg`, 'image/jpeg'),
      'a counted view': () => ({
        send: () =>
          call('post', `/_views/${site.username}`, SITE_HOST, target()).set(
            'Origin',
            SITE,
          ),
        status: 204,
        headers: { ...robots, 'cache-control': 'no-store' },
      }),
    };
  }

  function projectCases(): Cases {
    const origin = () => `http://${projectHost(site.game)}`;
    const get = (url: string, destination?: string) => () => {
      const test = call('get', url, projectHost(site.game));
      return destination ? test.set('Sec-Fetch-Dest', destination) : test;
    };
    return {
      'a page in the player': () => ({
        send: get('/', 'iframe'),
        status: 200,
        headers: {
          ...projectFile(origin()),
          ...ALLOWLIST,
          'content-type': HTML_TYPE,
        },
      }),
      'a page asked without Sec-Fetch headers, without allowlist': () => ({
        send: get('/'),
        status: 200,
        headers: { ...projectFile(origin()), 'content-type': HTML_TYPE },
      }),
      'a script': () => ({
        send: get('/game.js', 'script'),
        status: 200,
        headers: {
          ...projectFile(origin()),
          ...ALLOWLIST,
          'content-type': 'text/javascript; charset=utf-8',
        },
      }),
      'a missing file of a project': () => ({
        send: get('/missing.js', 'script'),
        status: 404,
        headers: {
          ...projectFile(origin()),
          ...ALLOWLIST,
          ...REFUSED_FILE,
        },
      }),
      'the address of no project': () => ({
        send: () => call('get', '/', projectHost(UNKNOWN_PROJECT)),
        status: 404,
        headers: REFUSED_FILE,
      }),
      'a direct visit, redirected to the full page': () => ({
        send: get('/', 'document'),
        status: 302,
        headers: {
          ...NOINDEX,
          'cache-control': 'no-store',
          location: `${SITE}/${site.username}/projects/game/play`,
          'content-type': 'text/plain; charset=utf-8',
          vary: 'Sec-Fetch-Dest, Accept',
        },
      }),
      'a preflight': () => ({
        send: () => call('options', '/game.js', projectHost(site.game)),
        status: 204,
        headers: {
          ...NOINDEX,
          'access-control-allow-origin': '*',
          'access-control-allow-methods': 'GET, HEAD',
          'access-control-allow-headers': '*',
          'access-control-max-age': '600',
          vary: 'Sec-Fetch-Dest',
        },
      }),
    };
  }

  const previewCases: Cases = {
    'a preview page': () => ({
      send: () => call('get', `${previewBase}/projects/game`, SITE_HOST),
      status: 200,
      headers: {
        ...portfolio({
          nonce: true,
          frame: `http://${projectHost(temporaryId)}`,
        }),
        ...PREVIEW_ONLY,
        'content-type': HTML_TYPE,
        'content-language': 'fr',
      },
      nonce: true,
    }),
    'the full page of a project in a preview': () => ({
      send: () => call('get', `${previewBase}/projects/game/play`, SITE_HOST),
      status: 200,
      headers: {
        ...portfolio({ frame: `http://${projectHost(temporaryId)}` }),
        ...PREVIEW_ONLY,
        'content-type': HTML_TYPE,
        'content-language': 'fr',
      },
    }),
    'a preview image': () => ({
      send: () => call('get', `${previewBase}/assets/avatar`, SITE_HOST),
      status: 200,
      headers: {
        ...portfolio(),
        ...PREVIEW_ONLY,
        'content-type': 'image/png',
      },
    }),
    'an unknown preview token': () => ({
      send: () => call('get', `/_preview/${UNKNOWN_TOKEN}`, SITE_HOST),
      status: 404,
      headers: {
        ...portfolio(),
        ...PREVIEW_ONLY,
        'content-type': HTML_TYPE,
        'content-language': 'fr',
      },
    }),
    'a project file under its temporary id, framed by the application too':
      () => ({
        send: () =>
          call('get', '/', projectHost(temporaryId)).set(
            'Sec-Fetch-Dest',
            'iframe',
          ),
        status: 200,
        headers: {
          ...projectFile(
            `http://${projectHost(temporaryId)}`,
            `${SITE} ${APP}`,
          ),
          ...ALLOWLIST,
          'cache-control': 'no-store',
          'content-type': HTML_TYPE,
        },
      }),
    'a preview page in production, still not indexed': () => ({
      send: () =>
        call(
          'get',
          `${productionPreview}/projects/linked`,
          SITE_HOST,
          production,
        ),
      status: 200,
      headers: {
        ...portfolio({ nonce: true }),
        ...PREVIEW_ONLY,
        'content-type': HTML_TYPE,
        'content-language': 'fr',
      },
      nonce: true,
    }),
  };

  const singleDomainCases: Cases = {
    'a project page framing a subdomain of the site': () => ({
      send: () =>
        call('get', `/${site.username}/projects/game`, SITE_HOST, singleDomain),
      status: 200,
      headers: {
        ...NOINDEX,
        ...portfolio({
          nonce: true,
          frame: `http://${site.game}.localhost:3000`,
        }),
        'content-type': HTML_TYPE,
        'content-language': 'fr',
        'cache-control': 'no-cache',
      },
      nonce: true,
    }),
    'a page in the player': () => ({
      send: () =>
        call('get', '/', `${site.game}.localhost:3000`, singleDomain).set(
          'Sec-Fetch-Dest',
          'iframe',
        ),
      status: 200,
      headers: {
        ...projectFile(`http://${site.game}.localhost:3000`),
        ...ALLOWLIST,
        'content-type': HTML_TYPE,
      },
    }),
  };

  const otherCases: Cases = {
    'an unknown host': () => ({
      send: () => call('get', '/', 'unknown.example'),
      status: 404,
      headers: { ...NOINDEX, 'content-type': JSON_TYPE },
    }),
    'an unknown host in production': () => ({
      send: () => call('get', '/', 'unknown.example', production),
      status: 404,
      headers: { ...NOINDEX, 'content-type': JSON_TYPE },
    }),
  };

  const outsideProduction = siteCases(() => security.app, NOINDEX, {
    versioned: 'no-cache',
    unversioned: 'no-cache',
  });
  const inProduction = siteCases(
    () => production,
    {},
    {
      versioned: 'public, max-age=31536000, immutable',
      unversioned: 'public, max-age=3600',
    },
  );

  const GROUPS: [string, Cases][] = [
    ['the application origin', applicationCases],
    ['the portfolios origin outside production', outsideProduction],
    ['the portfolios origin in production', inProduction],
    ['the projects origin', projectCases()],
    ['a private preview', previewCases],
    ['a single domain for portfolios and projects', singleDomainCases],
    ['an unknown host', otherCases],
  ];

  beforeAll(async () => {
    security = await openSecurityApp();
    production = await createTestApp({
      origins: { isProduction: true },
      trustProxyHops: 1,
    });
    singleDomain = await createTestApp({
      origins: { projects: new URL(SITE) },
      trustProxyHops: 1,
    });
    await production.listen(0);
    await singleDomain.listen(0);
    site = await security.createSite();
    previewBase = await security.createPreview(site);
    temporaryId = await security.playerId(previewBase);
    const account = await security.database.manager.findOneByOrFail(User, {
      id: site.id,
    });
    const { token } = await production.get(PreviewsService).create(account, {});
    productionPreview = `/_preview/${token}`;
  });

  afterAll(async () => {
    await production.close();
    await singleDomain.close();
    await security.close();
  });

  describe.each(GROUPS)('%s', (_, cases) => {
    it.each(Object.keys(cases))(
      'answers %s with exactly its headers',
      async (name) => {
        await answer(cases[name]());
      },
    );
  });

  it('refuses a badly encoded preview address without private content', async () => {
    const response = await call('get', `${previewBase}/%`, SITE_HOST);
    expect(response.status).toBe(400);
    expect(response.text).not.toContain(previewBase.split('/')[2]);
    expect(response.text).not.toContain(site.username);
  });

  it('gives the session cookie of a renewal with no-store and its attributes', async () => {
    const response = await call('post', '/api/auth/refresh', APP_HOST)
      .set('Origin', APP)
      .set('Cookie', site.cookie);
    expect(response.status).toBe(204);
    const { 'set-cookie': cookies, ...headers } = headersOf(response);
    expect(headers).toEqual({ ...APPLICATION, 'cache-control': 'no-store' });
    expect((cookies as string[]).map(cookieShape)).toEqual([
      'accessToken=<token>; Max-Age=900; Path=/; Expires=<date>; HttpOnly; SameSite=Lax',
    ]);
  });

  it('sets no cookie from the portfolios or projects origins, even to a signed-in browser', async () => {
    const set: string[] = [];
    for (const [group, cases] of GROUPS.filter(
      ([, cases]) => cases !== applicationCases,
    )) {
      for (const [name, build] of Object.entries(cases)) {
        const response = await build().send().set('Cookie', site.cookie);
        if (response.headers['set-cookie']) {
          set.push(`${group}: ${name}`);
        }
      }
    }
    expect(set).toEqual([]);
  });

  it('gives CORS headers from the projects origin only, whatever the asking origin', async () => {
    const requests: [string, () => request.Test][] = [
      ['a preview page', previewCases['a preview page']().send],
      ['a preview image', previewCases['a preview image']().send],
      [
        'a preflight of the application',
        () => call('options', '/api/portfolio', APP_HOST),
      ],
      [
        'a preflight of the portfolios',
        () => call('options', `/${site.username}`, SITE_HOST),
      ],
      [
        'a preflight of the views',
        () => call('options', `/_views/${site.username}`, SITE_HOST),
      ],
    ];
    const listed = [
      applicationCases,
      outsideProduction,
      inProduction,
      otherCases,
    ];
    for (const [group, cases] of GROUPS.filter(([, cases]) =>
      listed.includes(cases),
    )) {
      for (const [name, build] of Object.entries(cases)) {
        requests.push([`${group}: ${name}`, build().send]);
      }
    }
    const allowed: string[] = [];
    for (const [name, send] of requests) {
      const response = await send()
        .set('Origin', `http://${projectHost(site.game)}`)
        .set('Access-Control-Request-Method', 'POST');
      const cors = Object.keys(response.headers).filter((header) =>
        header.startsWith('access-control-'),
      );
      if (cors.length > 0) {
        allowed.push(`${name}: ${cors.join(', ')}`);
      }
    }
    expect(allowed).toEqual([]);
  });
});
