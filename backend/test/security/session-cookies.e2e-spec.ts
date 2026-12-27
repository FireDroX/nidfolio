import { rmSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer, type Server } from 'node:https';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { BrowserContext, Page } from 'playwright-core';
import { User } from '../../src/users/entities/user.entity.js';
import {
  close,
  createCertificate,
  launch,
  listen,
} from '../support/browser.js';
import { type FakeProfile, profile } from '../support/fake-github.js';
import {
  type Account,
  openSecurityApp,
  type SecurityApp,
  type Site,
} from './support/security-app.js';

const DOMAIN = 'folio.test';
const SIBLING = `sibling.${DOMAIN}`;
const NAMES = ['accessToken', 'refreshToken', 'oauthState'];
const PATHS = ['/', '/api'];
const UNPREFIXED = NAMES.flatMap((name) =>
  PATHS.map((cookiePath) => `${name} .${DOMAIN}${cookiePath}`),
);

interface Received {
  host: string;
  cookie: string;
}

interface Planted {
  values: Record<string, string>;
  state: string;
  code: string;
}

describe('session cookies against a sibling subdomain', () => {
  const received: Received[] = [];
  const contexts: BrowserContext[] = [];
  let folder: string;
  let server: Server;
  let witness: Server;
  let github: Server;
  let security: SecurityApp;
  let victim: Site;
  let attacker: Account;
  let planted: Planted;
  let signingIn: FakeProfile;
  let resolverRules: string;
  let site: string;
  let application: string;
  let sibling: string;

  const cookiesOf = async (context: BrowserContext) =>
    (await context.cookies()).map(
      ({ name, domain, path: cookiePath }) => `${name} ${domain}${cookiePath}`,
    );

  function record({ headers }: IncomingMessage): void {
    received.push({ host: headers.host!, cookie: headers.cookie ?? '' });
  }

  function authorize(url: string, response: ServerResponse): void {
    const { searchParams } = new URL(url, 'https://github.com');
    const code = security.github.issueCode(
      signingIn,
      searchParams.get('code_challenge')!,
    );
    const callback = new URL(searchParams.get('redirect_uri')!);
    callback.search = new URLSearchParams({
      state: searchParams.get('state')!,
      code,
    }).toString();
    response.writeHead(302, { location: callback.href }).end();
  }

  async function prepareAttack(): Promise<Planted> {
    const started = await security
      .api('get', '/api/auth/github', { origin: null })
      .expect(302);
    const [cookie] = started.headers['set-cookie'] as unknown as string[];
    const { searchParams } = new URL(started.headers.location);
    const session = new URLSearchParams(
      attacker.cookie.replaceAll('__Host-', '').replaceAll('; ', '&'),
    );
    return {
      values: {
        accessToken: session.get('accessToken')!,
        refreshToken: session.get('refreshToken')!,
        oauthState: cookie.split(';')[0].split('=')[1],
      },
      state: searchParams.get('state')!,
      code: security.github.issueCode(
        profile(attacker.githubId, 'attacker', 'attacker@example.org'),
        searchParams.get('code_challenge')!,
      ),
    };
  }

  async function open() {
    const context = await launch(folder, { resolverRules });
    contexts.push(context);
    return { context, page: context.pages()[0] };
  }

  async function plant(page: Page): Promise<void> {
    await page.goto(`${sibling}/`);
    const cookies = NAMES.flatMap((name) =>
      PATHS.flatMap((cookiePath) =>
        [name, `__Host-${name}`].map(
          (planned) =>
            `${planned}=${planted.values[name]}; Domain=${DOMAIN}; Path=${cookiePath}; Secure`,
        ),
      ),
    );
    await page.evaluate(
      `for (const cookie of ${JSON.stringify(cookies)}) document.cookie = cookie`,
    );
    await expect
      .poll(() => cookiesOf(page.context()))
      .toEqual(expect.arrayContaining(UNPREFIXED));
  }

  async function signIn(page: Page): Promise<void> {
    signingIn = profile(victim.githubId, 'victim', 'victim@example.org');
    await page.goto(`${application}/api/auth/github`);
  }

  async function call(page: Page, method: 'GET' | 'POST', url: string) {
    await page.goto(`${application}/api/health`);
    return page.evaluate<{ status: number; body: { id?: number } }>(
      `fetch('${url}', { method: '${method}' }).then(async (response) => ({
        status: response.status,
        body: response.status === 204 ? {} : await response.json(),
      }))`,
    );
  }

  const me = (page: Page) => call(page, 'GET', '/api/auth/me');

  const sessionVersion = async ({ id }: Account) => {
    const user = await security.database.manager.findOneByOrFail(User, { id });
    return user.sessionVersion;
  };

  beforeAll(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'cookies-'));
    const tls = createCertificate(folder, [DOMAIN, `*.${DOMAIN}`]);
    let serve = (_request: IncomingMessage, response: ServerResponse) => {
      response.writeHead(503).end();
    };
    github = createServer(tls, (request, response) => {
      authorize(request.url!, response);
    });
    server = createServer(tls, (request, response) => {
      record(request);
      request.headers['x-forwarded-for'] = security.nextIp();
      serve(request, response);
    });
    witness = createServer(tls, (request, response) => {
      record(request);
      response
        .writeHead(200, { 'Content-Type': 'text/html' })
        .end('<!doctype html><title>Sibling</title>');
    });
    const port = await listen(server);
    site = `https://${DOMAIN}:${port}`;
    application = `https://app.${DOMAIN}:${port}`;
    sibling = `https://${SIBLING}:${await listen(witness)}`;
    resolverRules = `MAP github.com 127.0.0.1:${await listen(github)}, MAP * 127.0.0.1`;
    security = await openSecurityApp({
      app: new URL(application),
      site: new URL(site),
      projects: new URL(site),
    });
    serve = security.app.getHttpAdapter().getInstance() as typeof serve;
    victim = await security.createSite();
    attacker = await security.createAccount();
    planted = await prepareAttack();
  }, 60_000);

  beforeEach(() => {
    received.length = 0;
  });

  afterEach(async () => {
    for (const context of contexts.splice(0)) {
      await context.close();
    }
  });

  afterAll(async () => {
    await security?.close();
    await close(server);
    await close(witness);
    await close(github);
    rmSync(folder, { recursive: true, force: true });
  });

  it('lets a sibling plant unprefixed cookies on the domain, never __Host- ones', async () => {
    const { context, page } = await open();
    await plant(page);

    expect((await cookiesOf(context)).sort()).toEqual([...UNPREFIXED].sort());
  }, 60_000);

  it('keeps, renews and closes the session of the victim despite planted cookies', async () => {
    const { context, page } = await open();
    await signIn(page);
    await plant(page);
    const own = { status: 200, body: { id: victim.id } };

    expect(await me(page)).toMatchObject(own);
    expect(received.at(-1)!.cookie).toContain(
      `accessToken=${planted.values.accessToken}`,
    );

    await context.clearCookies({ name: '__Host-accessToken' });
    expect((await me(page)).status).toBe(401);
    expect((await call(page, 'POST', '/api/auth/refresh')).status).toBe(204);
    expect(await me(page)).toMatchObject(own);

    expect((await call(page, 'POST', '/api/auth/logout')).status).toBe(204);
    expect((await me(page)).status).toBe(401);
    expect(await sessionVersion(victim)).toBe(1);
    expect(await sessionVersion(attacker)).toBe(0);
    await security.api('get', '/api/auth/me', attacker).expect(200);
  }, 60_000);

  it('never signs a visitor into the account of the planted cookies', async () => {
    const { page } = await open();
    await plant(page);

    expect((await me(page)).status).toBe(401);
    expect((await call(page, 'POST', '/api/auth/refresh')).status).toBe(401);
    expect((await me(page)).status).toBe(401);
    expect(await sessionVersion(attacker)).toBe(0);
  }, 60_000);

  it('finishes no sign-in with a planted oauthState', async () => {
    const { context, page } = await open();
    await plant(page);
    const { state, code } = planted;
    const query = new URLSearchParams({ state, code }).toString();
    const callback = `/api/auth/github/callback?${query}`;

    await page.goto(`${application}${callback}`);

    expect(page.url()).toBe(`${application}/login?error=invalid_state`);
    expect(
      (await context.cookies()).filter(({ name }) =>
        name.startsWith('__Host-'),
      ),
    ).toEqual([]);
    const control = await security.api('get', callback, {
      cookie: `__Host-oauthState=${planted.values.oauthState}`,
      origin: null,
    });
    expect(control.headers.location).toBe(`${application}/`);
  }, 60_000);

  it('sets no cookie from the site or a playable project', async () => {
    const { context, page } = await open();
    const set: string[] = [];
    const answered: string[] = [];
    context.on('response', async (response) => {
      const { host } = new URL(response.url());
      answered.push(host);
      const cookie = await response.headerValue('set-cookie');
      if (cookie !== null) {
        set.push(`${host} ${cookie}`);
      }
    });

    await page.goto(`${site}/${victim.username}`);
    await page.goto(`${site}/${victim.username}/projects/game`);
    const playing = `${victim.game}.${new URL(site).host}`;
    await expect.poll(() => answered).toContain(playing);
    await page.waitForLoadState('networkidle');

    expect(set).toEqual([]);
    expect(await context.cookies()).toEqual([]);
  }, 60_000);

  it('keeps the session out of reach of a sibling subdomain', async () => {
    const { context, page } = await open();
    await signIn(page);
    const host = new URL(application).hostname;

    const session = (await context.cookies()).filter(({ name }) =>
      name.startsWith('__Host-'),
    );
    expect(
      session.map(({ name, domain, httpOnly, secure, sameSite }) => ({
        name,
        domain,
        httpOnly,
        secure,
        sameSite,
      })),
    ).toEqual(
      expect.arrayContaining(
        ['__Host-accessToken', '__Host-refreshToken'].map((name) => ({
          name,
          domain: host,
          httpOnly: true,
          secure: true,
          sameSite: 'Lax',
        })),
      ),
    );
    await page.goto(`${application}/api/health`);
    expect(await page.evaluate('document.cookie')).toBe('');

    await plant(page);
    await page.reload();

    expect(await page.evaluate('document.cookie')).not.toContain('__Host-');
    const reached = received.filter(
      (request) => request.host === new URL(sibling).host,
    );
    expect(reached.at(-1)!.cookie).toContain('accessToken=');
    expect(reached.filter(({ cookie }) => cookie.includes('__Host-'))).toEqual(
      [],
    );
  }, 60_000);
});
