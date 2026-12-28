import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { DuplicateAccountException } from '../src/common/exceptions/users/duplicate-account.exception.js';
import type { Origins } from '../src/origins/origins.interface.js';
import { OauthAccount } from '../src/users/entities/oauth-account.entity.js';
import { User } from '../src/users/entities/user.entity.js';
import type { UsersRepository } from '../src/users/persistence/users.repository.js';
import { UsersService } from '../src/users/services/users.service.js';
import { createTestApp } from './support/create-test-app.js';
import {
  FakeGithub,
  type FakeProfile,
  profile,
} from './support/fake-github.js';
import { openTestDatabase } from './support/test-database.js';

const APP = 'http://app.localhost:5173';
const PRODUCTION = 'https://app.example.com';
const CALLBACK = '/api/auth/github/callback';

type Cookies = Record<string, string>;

function cookiesOf(response: request.Response): Cookies {
  const headers = (response.headers['set-cookie'] ?? []) as unknown as string[];
  return Object.fromEntries(
    headers.map((header) => [header.slice(0, header.indexOf('=')), header]),
  );
}

function pair(header: string): string {
  return header.split(';')[0];
}

function valueOf(header: string): string {
  return pair(header).slice(pair(header).indexOf('=') + 1);
}

function expectCookie(
  header: string,
  { secure, cleared = false }: { secure: boolean; cleared?: boolean },
): void {
  const attributes = header.split('; ').slice(1);
  expect(attributes.map((attribute) => attribute.split('=')[0]).sort()).toEqual(
    [
      'Expires',
      'HttpOnly',
      ...(cleared ? [] : ['Max-Age']),
      'Path',
      'SameSite',
      ...(secure ? ['Secure'] : []),
    ],
  );
  expect(attributes).toContain('Path=/');
  expect(attributes).toContain('SameSite=Lax');
  if (cleared) {
    expect(valueOf(header)).toBe('');
    expect(attributes).toContain('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  }
}

function errorLocation(code: string): string {
  return `${APP}/login?error=${code}`;
}

describe('authentication', () => {
  let app: NestExpressApplication;
  let database: DataSource;
  let github: FakeGithub;
  let visitor = 0;

  function api(
    method: 'get' | 'post',
    path: string,
    {
      cookies = [] as string[],
      target = app,
      ip = `198.51.100.${++visitor}`,
    } = {},
  ): request.Test {
    const test = request(target.getHttpServer())
      [method](path)
      .set('Host', target.get<Origins>('Origins').app.host)
      .set('X-Forwarded-For', ip);
    return cookies.length > 0
      ? test.set('Cookie', cookies.map(pair).join('; '))
      : test;
  }

  async function start(redirect?: string, target = app) {
    const query =
      redirect === undefined ? '' : `?redirect=${encodeURIComponent(redirect)}`;
    const response = await api('get', `/api/auth/github${query}`, { target });
    const location = new URL(response.headers.location);
    return {
      response,
      location,
      state: location.searchParams.get('state')!,
      challenge: location.searchParams.get('code_challenge')!,
      cookie: Object.values(cookiesOf(response))[0],
    };
  }

  function callback(
    query: Record<string, string>,
    cookie?: string,
    target = app,
  ): request.Test {
    return api('get', CALLBACK, {
      cookies: cookie ? [cookie] : [],
      target,
    }).query(query);
  }

  async function signIn(
    account: FakeProfile,
    { redirect, target = app }: { redirect?: string; target?: typeof app } = {},
  ) {
    const { state, challenge, cookie } = await start(redirect, target);
    const code = github.issueCode(account, challenge);
    const response = await callback({ state, code }, cookie, target);
    const cookies = cookiesOf(response);
    return {
      response,
      cookies,
      access: cookies.accessToken,
      refresh: cookies.refreshToken,
    };
  }

  function me(access: string, target = app): request.Test {
    return api('get', '/api/auth/me', { cookies: [access], target });
  }

  function expectRateLimited(response: request.Response): void {
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe(errorLocation('rate_limited'));
    expect(response.headers['content-type']).not.toContain('json');
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['retry-after']).toBeUndefined();
    expect(response.headers['set-cookie']).toBeUndefined();
  }

  function expectNoSession(response: request.Response, code: string): void {
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe(errorLocation(code));
    const cookies = cookiesOf(response);
    expect(Object.keys(cookies)).toEqual(['oauthState']);
    expect(valueOf(cookies.oauthState)).toBe('');
  }

  async function accounts() {
    return {
      users: await database.manager.find(User, { order: { id: 'ASC' } }),
      oauth: await database.manager.find(OauthAccount),
    };
  }

  function secretOf(key: string): string {
    return app.get(ConfigService).getOrThrow<string>(key);
  }

  beforeAll(async () => {
    database = await openTestDatabase();
    app = await createTestApp({ origins: {}, trustProxyHops: 1 });
  });

  beforeEach(async () => {
    github = new FakeGithub();
    vi.stubGlobal('fetch', github.fetch);
    await database.manager.deleteAll(User);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await database.manager.deleteAll(User);
    await app.close();
    await database.destroy();
  });

  describe('signing in', () => {
    it('sends the browser to GitHub with a state and PKCE', async () => {
      const { response, location, state, challenge, cookie } = await start();
      expect(response.status).toBe(302);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(location.origin + location.pathname).toBe(
        'https://github.com/login/oauth/authorize',
      );
      expect(Object.fromEntries(location.searchParams)).toEqual({
        client_id: 'test-client-id',
        redirect_uri: `${APP}${CALLBACK}`,
        scope: 'user:email',
        state,
        code_challenge: challenge,
        code_challenge_method: 'S256',
      });
      expect(state).toMatch(/^[\w-]{43}$/);
      expectCookie(cookie, { secure: false });
      expect((await start()).state).not.toBe(state);
    });

    it('creates the account on the first sign-in', async () => {
      const { response, access } = await signIn(
        profile(1001, 'ada', 'ada@example.org'),
      );
      expect(response.status).toBe(302);
      expect(response.headers.location).toBe(`${APP}/`);
      expect(response.headers['cache-control']).toBe('no-store');

      const { users, oauth } = await accounts();
      expect(users).toHaveLength(1);
      expect(oauth).toEqual([
        {
          provider: 'github',
          providerUserId: '1001',
          userId: users[0].id,
          login: 'ada',
        },
      ]);

      const answer = await me(access);
      expect(answer.status).toBe(200);
      expect(answer.headers['cache-control']).toBe('no-store');
      expect(answer.body).toEqual({
        id: users[0].id,
        email: 'ada@example.org',
        role: 'user',
        plan: 'free',
        signInMethods: [{ provider: 'github', login: 'ada' }],
      });
    });

    it('finds the same account after the login and e-mail changed', async () => {
      await signIn(profile(1001, 'ada', 'ada@example.org'));
      const before = await accounts();

      const { access } = await signIn(
        profile(1001, 'countess', 'new@example.org'),
      );
      expect((await me(access)).body).toMatchObject({
        id: before.users[0].id,
        email: 'ada@example.org',
        signInMethods: [{ provider: 'github', login: 'countess' }],
      });
      const after = await accounts();
      expect(after.users).toEqual(before.users);
      expect(after.oauth).toEqual([{ ...before.oauth[0], login: 'countess' }]);

      const unverified = await signIn({ id: 1001, login: 'ada', emails: [] });
      expect(unverified.access).toBeDefined();
    });

    it.each([
      ['no e-mail', []],
      [
        'an unverified e-mail',
        [{ email: 'ada@example.org', primary: true, verified: false }],
      ],
      [
        'an unverified primary e-mail beside a verified one',
        [
          { email: 'ada@example.org', primary: true, verified: false },
          { email: 'other@example.org', primary: false, verified: true },
        ],
      ],
    ])('creates no account with %s', async (_, emails) => {
      const { response } = await signIn({ id: 1001, login: 'ada', emails });
      expectNoSession(response, 'email_unverified');
      expect(await accounts()).toEqual({ users: [], oauth: [] });
    });

    it('never attaches a second GitHub account to a known e-mail', async () => {
      await signIn(profile(1001, 'ada', 'ada@example.org'));
      const before = await accounts();
      const { response } = await signIn(
        profile(2002, 'mallory', 'ADA@example.org'),
      );
      expectNoSession(response, 'email_taken');
      expect(await accounts()).toEqual(before);
    });

    it('creates one account for two simultaneous first sign-ins', async () => {
      const account = profile(1001, 'ada', 'ada@example.org');
      const both = await Promise.all([signIn(account), signIn(account)]);
      for (const { access } of both) {
        expect(access).toBeDefined();
      }
      expect((await accounts()).users).toHaveLength(1);
    });

    it('writes the account and its GitHub identity together or not at all', async () => {
      const repository = app.get<UsersRepository>('UsersRepository');
      const account = {
        email: 'ada@example.org',
        provider: 'github',
        providerUserId: '1001',
        login: 'ada',
      };
      await repository.createWithOauthAccount(account);
      const before = await accounts();
      for (const duplicate of [
        { ...account, email: 'other@example.org' },
        { ...account, providerUserId: '2002' },
      ]) {
        await expect(
          repository.createWithOauthAccount(duplicate),
        ).rejects.toThrow(DuplicateAccountException);
      }
      expect(await accounts()).toEqual(before);
    });

    it.each([
      ['/projects?tab=drafts#top', `${APP}/projects?tab=drafts#top`],
      ['//evil.com', `${APP}/`],
      ['/\\evil.com', `${APP}/`],
      ['https://evil.com', `${APP}/`],
      ['/.//evil.com', `${APP}/`],
      ['/x/../api/auth/github', `${APP}/`],
    ])('redirects %s only inside the dashboard', async (redirect, expected) => {
      const { response } = await signIn(
        profile(1001, 'ada', 'ada@example.org'),
        { redirect },
      );
      expect(response.headers.location).toBe(expected);
    });
  });

  describe('refused sign-ins', () => {
    const ada = profile(1001, 'ada', 'ada@example.org');

    async function expectNoAccount() {
      expect(await accounts()).toEqual({ users: [], oauth: [] });
    }

    it('opens no session without a state, or with a wrong one', async () => {
      const { state, challenge, cookie } = await start();
      const code = github.issueCode(ada, challenge);
      const other = await start();
      for (const [query, sent] of [
        [{ code }, cookie],
        [{ code, state: 'wrong' }, cookie],
        [{ code, state }, undefined],
        [{ code, state }, other.cookie],
        [{ code, state }, `oauthState=${valueOf(cookie)}x`],
        [{ code, state }, 'oauthState=j%3A%7B%22state%22%3A1%7D'],
      ] as const) {
        expectNoSession(await callback(query, sent), 'invalid_state');
      }
      const repeated = await api(
        'get',
        `${CALLBACK}?code=${code}&state=${state}&state=${state}`,
        { cookies: [cookie] },
      );
      expectNoSession(repeated, 'invalid_state');
      expect(github.tokens).toEqual([]);
      await expectNoAccount();
    });

    it('refuses a replayed state, even with its cookie', async () => {
      const { state, challenge, cookie } = await start();
      const code = github.issueCode(ada, challenge);
      const first = await callback({ state, code }, cookie);
      expect(cookiesOf(first).accessToken).toBeDefined();
      expect(valueOf(cookiesOf(first).oauthState)).toBe('');

      const replay = await callback(
        { state, code: github.issueCode(ada, challenge) },
        cookie,
      );
      expectNoSession(replay, 'invalid_state');
      expect(github.tokens).toHaveLength(1);
    });

    it('reports a refusal by the user and consumes the state', async () => {
      const { state, challenge, cookie } = await start();
      expectNoSession(
        await callback({ state, error: 'access_denied' }, cookie),
        'access_denied',
      );
      const code = github.issueCode(ada, challenge);
      expectNoSession(await callback({ state, code }, cookie), 'invalid_state');
      await expectNoAccount();
    });

    it.each([
      ['missing', {}],
      ['empty', { code: '' }],
      ['oversized', { code: 'a'.repeat(257) }],
      ['unknown to GitHub', { code: 'unknown' }],
    ])('refuses a code that is %s', async (_, query) => {
      const { state, cookie } = await start();
      expectNoSession(
        await callback({ state, ...query }, cookie),
        'invalid_code',
      );
      await expectNoAccount();
    });

    it('refuses a code obtained for another PKCE challenge', async () => {
      const { state, cookie } = await start();
      const code = github.issueCode(ada, (await start()).challenge);
      expectNoSession(await callback({ state, code }, cookie), 'invalid_code');
    });

    it.each(['status', 'network'] as const)(
      'comes back to the sign-in page on a GitHub %s failure',
      async (outage) => {
        const { state, challenge, cookie } = await start();
        const code = github.issueCode(ada, challenge);
        github.outage = outage;
        expectNoSession(
          await callback({ state, code }, cookie),
          'github_unavailable',
        );
        await expectNoAccount();
      },
    );

    it('hides an unexpected failure behind server_error', async () => {
      const logged: unknown[][] = [];
      vi.spyOn(Logger.prototype, 'error').mockImplementation((...args) => {
        logged.push(args);
      });
      vi.spyOn(app.get(UsersService), 'signInWithGithub').mockRejectedValue(
        new TypeError('SELECT secret FROM users'),
      );
      const { response } = await signIn(ada);
      expectNoSession(response, 'server_error');
      expect(logged).toEqual([['server_error: TypeError']]);
    });

    it('answers a failing database without any detail', async () => {
      const { access } = await signIn(ada);
      const { refresh } = await signIn(ada);
      vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      vi.spyOn(app.get(UsersService), 'findById').mockRejectedValue(
        new Error('SELECT secret FROM users'),
      );
      for (const response of [
        await me(access),
        await api('post', '/api/auth/refresh', { cookies: [refresh] }).set(
          'Origin',
          APP,
        ),
      ]) {
        expect(response.status).toBe(500);
        expect(response.body).toEqual({ error: 'Internal server error' });
        expect(cookiesOf(response)).toEqual({});
      }
    });
  });

  it('keeps the GitHub token out of responses, database and logs', async () => {
    const output: string[] = [];
    const record = (...args: unknown[]) => {
      output.push(args.map((arg) => String(arg)).join(' '));
    };
    for (const level of ['log', 'warn', 'error', 'debug', 'verbose'] as const) {
      vi.spyOn(Logger.prototype, level).mockImplementation(record);
      vi.spyOn(Logger, level).mockImplementation(record);
    }
    for (const stream of [process.stdout, process.stderr]) {
      vi.spyOn(stream, 'write').mockImplementation((chunk) => {
        output.push(String(chunk));
        return true;
      });
    }
    const account = profile(1001, 'ada', 'ada@example.org');
    const success = await signIn(account);
    const answer = await me(success.access);
    github.apiOutage = true;
    const failure = await signIn(account);
    const stored = await accounts();
    vi.restoreAllMocks();

    expect(github.tokens).toHaveLength(2);
    expect(output.join('\n')).toContain('github_unavailable: status 500');
    const jwt = new JwtService();
    const exposed = JSON.stringify([
      [success.response, answer, failure.response].map(({ headers, text }) => ({
        headers,
        text,
      })),
      jwt.decode(valueOf(success.access)),
      jwt.decode(valueOf(success.refresh)),
      stored,
      output,
    ]);
    for (const token of github.tokens) {
      expect(exposed).not.toContain(token);
    }
  });

  describe('closed registration', () => {
    const ada = profile(1001, 'ada', 'ada@example.org');
    let closed: NestExpressApplication;

    beforeAll(async () => {
      closed = await createTestApp({
        origins: {},
        trustProxyHops: 1,
        registration: 'closed',
      });
    });

    afterAll(() => closed.close());

    it('creates no account, and says so back on the sign-in page', async () => {
      const { response } = await signIn(ada, { target: closed });
      expectNoSession(response, 'registration_closed');
      expect(await accounts()).toEqual({ users: [], oauth: [] });
    });

    it('still signs in an account created while it was open', async () => {
      await signIn(ada);
      const before = await accounts();

      const { response, access } = await signIn(ada, { target: closed });

      expect(response.headers.location).toBe(`${APP}/`);
      expect((await me(access, closed)).status).toBe(200);
      expect(await accounts()).toEqual(before);
    });
  });

  describe('session', () => {
    const ada = profile(1001, 'ada', 'ada@example.org');

    it('keeps the session in cookies limited to the application', async () => {
      const started = await start();
      const { cookies, access, refresh } = await signIn(ada);
      expect(Object.keys(cookies).sort()).toEqual([
        'accessToken',
        'oauthState',
        'refreshToken',
      ]);
      for (const header of [started.cookie, access, refresh]) {
        expectCookie(header, { secure: false });
      }
      expectCookie(cookies.oauthState, { secure: false, cleared: true });
      expect(started.cookie).toMatch(/^oauthState=/);
      expect(started.cookie).toContain('Max-Age=600;');
      expect(access).toContain('Max-Age=900;');
      expect(refresh).toContain('Max-Age=604800;');
      for (const [header, type] of [
        [access, 'access'],
        [refresh, 'refresh'],
      ]) {
        expect(new JwtService().decode(valueOf(header))).toEqual({
          sub: expect.any(String) as string,
          version: 0,
          type,
          iat: expect.any(Number) as number,
          exp: expect.any(Number) as number,
        });
      }
    });

    it('reads the account again on every request', async () => {
      const { access, refresh } = await signIn(ada);
      const { id } = (await accounts()).users[0];

      await database.manager.update(User, id, { role: 'admin' });
      expect((await me(access)).body).toMatchObject({ role: 'admin' });

      await database.manager.delete(OauthAccount, { userId: id });
      expect((await me(access)).body).toMatchObject({ signInMethods: [] });

      await database.manager.delete(User, id);
      const gone = await me(access);
      expect(gone.status).toBe(401);
      expect(gone.headers['cache-control']).toBe('no-store');

      const renewed = await api('post', '/api/auth/refresh', {
        cookies: [refresh],
      }).set('Origin', APP);
      expect(renewed.status).toBe(401);
      expect(Object.values(cookiesOf(renewed)).map(valueOf)).toEqual(['', '']);
    });

    it('answers 401 to any other token', async () => {
      const { access, refresh } = await signIn(ada);
      const { id } = (await accounts()).users[0];
      const jwt = new JwtService();
      const sign = (payload: object, secret: string) =>
        jwt.signAsync(payload, { secret, expiresIn: 60 });
      const secret = secretOf('JWT_ACCESS_SECRET');
      const sub = String(id);
      const version = 0;
      const oauthState = (await start()).cookie;

      expect((await api('get', '/api/auth/me')).status).toBe(401);
      for (const token of [
        await jwt.signAsync(
          {
            sub,
            version,
            type: 'access',
            exp: Math.floor(Date.now() / 1000) - 10,
          },
          { secret },
        ),
        await sign(
          { sub, version, type: 'access' },
          'forged-secret-'.repeat(3),
        ),
        await sign({ sub, version, type: 'refresh' }, secret),
        `${valueOf(access)}x`,
        valueOf(refresh),
        valueOf(oauthState),
      ]) {
        const response = await me(`accessToken=${token}`);
        expect(response.status).toBe(401);
      }
    });

    it('renews the access token alone from the refresh token', async () => {
      const { access, refresh } = await signIn(ada);
      const response = await api('post', '/api/auth/refresh', {
        cookies: [refresh],
      }).set('Origin', APP);
      expect(response.status).toBe(204);
      expect(response.headers['cache-control']).toBe('no-store');
      const cookies = cookiesOf(response);
      expect(Object.keys(cookies)).toEqual(['accessToken']);
      expect((await me(cookies.accessToken)).status).toBe(200);

      for (const sent of [[], [`refreshToken=${valueOf(access)}`]]) {
        const refused = await api('post', '/api/auth/refresh', {
          cookies: sent,
        }).set('Origin', APP);
        expect(refused.status).toBe(401);
        expect(Object.values(cookiesOf(refused)).map(valueOf)).toEqual([
          '',
          '',
        ]);
      }
    });

    it('closes the session, with or without one', async () => {
      const { access, refresh } = await signIn(ada);
      for (const sent of [[access, refresh], []]) {
        const response = await api('post', '/api/auth/logout', {
          cookies: sent,
        }).set('Origin', APP);
        expect(response.status).toBe(204);
        const cookies = cookiesOf(response);
        expect(Object.keys(cookies)).toEqual(['accessToken', 'refreshToken']);
        for (const header of Object.values(cookies)) {
          expectCookie(header, { secure: false, cleared: true });
        }
      }
    });

    it.each(['/api/auth/logout', '/api/auth/refresh'])(
      'refuses %s from another origin',
      async (path) => {
        const { access, refresh } = await signIn(ada);
        for (const origin of [
          undefined,
          'null',
          'http://localhost:3000',
          'https://evil.com',
        ]) {
          const test = api('post', path, { cookies: [access, refresh] });
          const response = await (origin ? test.set('Origin', origin) : test);
          expect(response.status).toBe(403);
          expect(cookiesOf(response)).toEqual({});
        }
      },
    );
  });

  describe('signing out', () => {
    const ada = profile(1001, 'ada', 'ada@example.org');
    const bob = profile(2002, 'bob', 'bob@example.org');

    function post(path: string, cookies: string[]): request.Test {
      return api('post', path, { cookies }).set('Origin', APP);
    }

    const refresh = (cookie: string) => post('/api/auth/refresh', [cookie]);
    const logout = (...cookies: string[]) => post('/api/auth/logout', cookies);

    function expectSignedOut(response: request.Response): void {
      expect(response.status).toBe(204);
      const cookies = cookiesOf(response);
      expect(Object.keys(cookies)).toEqual(['accessToken', 'refreshToken']);
      for (const header of Object.values(cookies)) {
        expectCookie(header, { secure: false, cleared: true });
      }
    }

    async function expectLive(session: { access: string; refresh: string }) {
      expect((await me(session.access)).status).toBe(200);
      expect((await refresh(session.refresh)).status).toBe(204);
    }

    async function expectRevoked(session: { access: string; refresh: string }) {
      expect((await me(session.access)).status).toBe(401);
      const renewed = await refresh(session.refresh);
      expect(renewed.status).toBe(401);
      expect(Object.values(cookiesOf(renewed)).map(valueOf)).toEqual(['', '']);
    }

    async function versions(): Promise<number[]> {
      return (await accounts()).users.map((user) => user.sessionVersion);
    }

    async function forge(
      name: 'accessToken' | 'refreshToken',
      {
        claims = { version: 0 },
        secret,
        lifetime = 60,
      }: { claims?: object; secret?: string; lifetime?: number } = {},
    ): Promise<string> {
      const type = name === 'accessToken' ? 'access' : 'refresh';
      const [{ id }] = (await accounts()).users;
      const token = await new JwtService().signAsync(
        {
          sub: String(id),
          ...claims,
          type,
          exp: Math.floor(Date.now() / 1000) + lifetime,
        },
        { secret: secret ?? secretOf(`JWT_${type.toUpperCase()}_SECRET`) },
      );
      return `${name}=${token}`;
    }

    it('refuses copies of both tokens afterwards', async () => {
      const session = await signIn(ada);
      await expectLive(session);
      expectSignedOut(await logout(session.access, session.refresh));
      await expectRevoked(session);
      expect(await versions()).toEqual([1]);
    });

    it('closes every session of the account', async () => {
      const here = await signIn(ada);
      const there = await signIn(ada);
      expectSignedOut(await logout(here.access, here.refresh));
      await expectRevoked(there);
    });

    it('leaves another account signed in', async () => {
      const mine = await signIn(ada);
      const other = await signIn(bob);
      expectSignedOut(await logout(mine.access, mine.refresh));
      await expectLive(other);
      expect(await versions()).toEqual([1, 0]);
    });

    it('opens a working session again, without reviving the old one', async () => {
      const old = await signIn(ada);
      expectSignedOut(await logout(old.access, old.refresh));
      const fresh = await signIn(ada);
      await expectLive(fresh);
      await expectRevoked(old);
    });

    it.each([
      ['without an access token', () => Promise.resolve([])],
      [
        'with an expired access token',
        async () => [await forge('accessToken', { lifetime: -10 })],
      ],
    ])('revokes from the refresh token %s', async (_, expired) => {
      const session = await signIn(ada);
      expectSignedOut(await logout(...(await expired()), session.refresh));
      await expectRevoked(session);
    });

    it('revokes from the access token alone', async () => {
      const session = await signIn(ada);
      expectSignedOut(await logout(session.access));
      await expectRevoked(session);
    });

    it.each([
      ['no token', () => Promise.resolve([])],
      [
        'forged tokens',
        async () => {
          const secret = 'forged-secret-'.repeat(3);
          return [
            await forge('accessToken', { secret }),
            await forge('refreshToken', { secret }),
          ];
        },
      ],
      [
        'expired tokens',
        async () => [
          await forge('accessToken', { lifetime: -10 }),
          await forge('refreshToken', { lifetime: -10 }),
        ],
      ],
      [
        'tokens without a version',
        async () => [
          await forge('accessToken', { claims: {} }),
          await forge('refreshToken', { claims: {} }),
        ],
      ],
    ])('closes no session with %s', async (_, sent) => {
      const session = await signIn(ada);
      expectSignedOut(await logout(...(await sent())));
      expect(await versions()).toEqual([0]);
      await expectLive(session);
    });

    it('closes no session with a cookie already revoked', async () => {
      const stolen = await signIn(ada);
      expectSignedOut(await logout(stolen.access, stolen.refresh));
      const fresh = await signIn(ada);
      expectSignedOut(await logout(stolen.access, stolen.refresh));
      expect(await versions()).toEqual([1]);
      await expectLive(fresh);
    });

    it('revokes once for two simultaneous sign-outs', async () => {
      const session = await signIn(ada);
      for (const response of await Promise.all([
        logout(session.access, session.refresh),
        logout(session.access, session.refresh),
      ])) {
        expectSignedOut(response);
      }
      expect(await versions()).toEqual([1]);
      await expectRevoked(session);
    });

    it('closes both accounts when each token belongs to one', async () => {
      const mine = await signIn(ada);
      const other = await signIn(bob);
      expectSignedOut(await logout(mine.access, other.refresh));
      await expectRevoked(mine);
      await expectRevoked(other);
    });

    it('leaves nothing usable after a renewal that overlaps it', async () => {
      const session = await signIn(ada);
      const service = app.get(UsersService);
      const findById = service.findById.bind(service);
      const spy = vi
        .spyOn(service, 'findById')
        .mockImplementationOnce(async (id) => {
          const stale = await findById(id);
          expectSignedOut(await logout(session.access, session.refresh));
          return stale;
        });
      const renewed = await refresh(session.refresh);
      expect(spy).toHaveBeenCalled();
      expect(renewed.status).toBe(204);
      expect(await versions()).toEqual([1]);
      expect((await me(cookiesOf(renewed).accessToken)).status).toBe(401);
    });

    it('keeps the cookies when the database fails, to try again', async () => {
      const session = await signIn(ada);
      vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      vi.spyOn(
        app.get<UsersRepository>('UsersRepository'),
        'revokeSessions',
      ).mockRejectedValueOnce(
        new Error('UPDATE users SET session_version = session_version + 1'),
      );
      const failed = await logout(session.access, session.refresh);
      expect(failed.status).toBe(500);
      expect(failed.body).toEqual({ error: 'Internal server error' });
      expect(failed.headers['set-cookie']).toBeUndefined();
      await expectLive(session);

      expectSignedOut(await logout(session.access, session.refresh));
      await expectRevoked(session);
    });

    it('refuses correctly signed tokens without a version', async () => {
      await signIn(ada);
      await expectRevoked({
        access: await forge('accessToken', { claims: {} }),
        refresh: await forge('refreshToken', { claims: {} }),
      });
      await expectLive({
        access: await forge('accessToken'),
        refresh: await forge('refreshToken'),
      });
    });

    it('never shows the session version', async () => {
      const { access } = await signIn(ada);
      expect(Object.keys((await me(access)).body as object).sort()).toEqual([
        'email',
        'id',
        'plan',
        'role',
        'signInMethods',
      ]);
    });

    it('checks a session with a single SQL query', async () => {
      const { access, refresh: token } = await signIn(ada);
      const source = app.get(DataSource);
      const queries: string[] = [];
      const createQueryRunner = source.createQueryRunner.bind(source);
      vi.spyOn(source, 'createQueryRunner').mockImplementation((...args) => {
        const runner = createQueryRunner(...args);
        const query = runner.query.bind(runner);
        vi.spyOn(runner, 'query').mockImplementation((sql, ...rest) => {
          queries.push(sql);
          return query(sql, ...rest) as Promise<never>;
        });
        return runner;
      });

      const lookup = expect.stringMatching(
        /^SELECT .* FROM `users` /,
      ) as string;
      const methods = expect.stringMatching(
        /^SELECT .* FROM `oauth_accounts` /,
      ) as string;
      for (const [send, expected] of [
        [() => me(access), [lookup, methods]],
        [() => refresh(token), [lookup]],
      ] as const) {
        queries.length = 0;
        expect((await send()).status).toBeLessThan(300);
        expect(queries).toEqual(expected);
      }

      queries.length = 0;
      expectSignedOut(await logout(access));
      expect(queries).toEqual([
        expect.stringMatching(
          /^UPDATE `users` SET `session_version` = `session_version` \+ 1 WHERE .*`id` = \?.* AND .*`session_version` = \?/,
        ),
      ]);
    });
  });

  describe('in production', () => {
    const ada = profile(1001, 'ada', 'ada@example.org');
    const bob = profile(2002, 'bob', 'bob@example.org');
    let production: NestExpressApplication;

    beforeAll(async () => {
      production = await createTestApp({
        origins: { isProduction: true, app: new URL(PRODUCTION) },
        trustProxyHops: 1,
      });
    });

    afterAll(() => production.close());

    function post(path: string, cookies: string[] = []): request.Test {
      return api('post', path, { cookies, target: production });
    }

    async function session(account: FakeProfile) {
      const { cookies } = await signIn(account, { target: production });
      return {
        access: valueOf(cookies['__Host-accessToken']),
        refresh: valueOf(cookies['__Host-refreshToken']),
      };
    }

    async function emailOf(cookies: string[]): Promise<string | number> {
      const response = await api('get', '/api/auth/me', {
        cookies,
        target: production,
      });
      return response.status === 200
        ? (response.body as { email: string }).email
        : response.status;
    }

    it('prefixes and secures the three cookies, set or cleared', async () => {
      const started = await start(undefined, production);
      expect(started.cookie).toMatch(/^__Host-oauthState=/);
      expectCookie(started.cookie, { secure: true });

      const { response, cookies } = await signIn(ada, { target: production });
      expect(response.headers.location).toBe(`${PRODUCTION}/`);
      expect(Object.keys(cookies).sort()).toEqual([
        '__Host-accessToken',
        '__Host-oauthState',
        '__Host-refreshToken',
      ]);
      const access = cookies['__Host-accessToken'];
      const refresh = cookies['__Host-refreshToken'];
      expectCookie(access, { secure: true });
      expectCookie(refresh, { secure: true });
      expectCookie(cookies['__Host-oauthState'], {
        secure: true,
        cleared: true,
      });
      expect(await emailOf([access])).toBe('ada@example.org');

      const renewed = await post('/api/auth/refresh', [refresh]).set(
        'Origin',
        PRODUCTION,
      );
      expect(renewed.status).toBe(204);
      expect(Object.keys(cookiesOf(renewed))).toEqual(['__Host-accessToken']);
      const fresh = cookiesOf(renewed)['__Host-accessToken'];
      expectCookie(fresh, { secure: true });
      expect(await emailOf([fresh])).toBe('ada@example.org');

      const closed = await post('/api/auth/logout', [fresh, refresh]).set(
        'Origin',
        PRODUCTION,
      );
      expect(closed.status).toBe(204);
      expect(Object.keys(cookiesOf(closed))).toEqual([
        '__Host-accessToken',
        '__Host-refreshToken',
      ]);
      for (const header of Object.values(cookiesOf(closed))) {
        expectCookie(header, { secure: true, cleared: true });
      }
    });

    it('ignores valid tokens sent under the unprefixed names', async () => {
      const { access, refresh } = await session(ada);
      expect(await emailOf([`accessToken=${access}`])).toBe(401);
      expect(await emailOf([`__Host-accessToken=${access}`])).toBe(
        'ada@example.org',
      );

      const refused = await post('/api/auth/refresh', [
        `refreshToken=${refresh}`,
      ]).set('Origin', PRODUCTION);
      expect(refused.status).toBe(401);
      expect(cookiesOf(refused)['__Host-accessToken']).toBeDefined();
      expect(valueOf(cookiesOf(refused)['__Host-accessToken'])).toBe('');

      const { state, challenge, cookie } = await start(undefined, production);
      const code = github.issueCode(ada, challenge);
      const planted = await callback(
        { state, code },
        `oauthState=${valueOf(cookie)}`,
        production,
      );
      expect(planted.headers.location).toBe(
        `${PRODUCTION}/login?error=invalid_state`,
      );
      expect(Object.keys(cookiesOf(planted))).toEqual(['__Host-oauthState']);
      expect(github.tokens).toHaveLength(1);
      const genuine = await callback({ state, code }, cookie, production);
      expect(genuine.headers.location).toBe(`${PRODUCTION}/`);
    });

    it('counts only the prefixed cookie when both names are sent', async () => {
      const own = await session(ada);
      const planted = await session(bob);

      expect(
        await emailOf([
          `accessToken=${planted.access}`,
          `__Host-accessToken=${own.access}`,
        ]),
      ).toBe('ada@example.org');
      expect(
        await emailOf([
          `accessToken=${planted.access}`,
          `__Host-accessToken=${own.access}x`,
        ]),
      ).toBe(401);

      const renewed = await post('/api/auth/refresh', [
        `refreshToken=${planted.refresh}`,
        `__Host-refreshToken=${own.refresh}`,
      ]).set('Origin', PRODUCTION);
      expect(await emailOf([cookiesOf(renewed)['__Host-accessToken']])).toBe(
        'ada@example.org',
      );

      const mine = await start(undefined, production);
      const other = await start(undefined, production);
      const response = await api('get', CALLBACK, {
        cookies: [`oauthState=${valueOf(other.cookie)}`, mine.cookie],
        target: production,
      }).query({
        state: mine.state,
        code: github.issueCode(ada, mine.challenge),
      });
      expect(response.headers.location).toBe(`${PRODUCTION}/`);
    });

    it.each(['/api/auth/logout', '/api/auth/refresh'])(
      'accepts %s from the exact application origin only',
      async (path) => {
        const { access, refresh } = await session(ada);
        const cookies = [
          `__Host-accessToken=${access}`,
          `__Host-refreshToken=${refresh}`,
        ];
        for (const origin of [
          undefined,
          'null',
          'https://evil.example.com',
          'https://example.com',
          'https://app.example.com:8443',
          'http://app.example.com',
          `${PRODUCTION}.evil.com`,
        ]) {
          const test = post(path, cookies);
          const response = await (origin ? test.set('Origin', origin) : test);
          expect(response.status).toBe(403);
          expect(cookiesOf(response)).toEqual({});
        }
        const accepted = await post(path, cookies).set('Origin', PRODUCTION);
        expect(accepted.status).toBe(204);
      },
    );
  });

  describe('rate limits', () => {
    let limited: NestExpressApplication;

    afterEach(() => limited.close());

    async function statuses(
      count: number,
      send: (index: number) => request.Test,
    ): Promise<number[]> {
      const answers: number[] = [];
      for (let index = 0; index < count; index++) {
        answers.push((await send(index)).status);
      }
      return answers;
    }

    async function expectAllowed(
      count: number,
      send: (index: number) => request.Test,
    ): Promise<void> {
      for (let index = 0; index < count; index++) {
        const { status, headers } = await send(index);
        expect(status).toBe(302);
        expect(headers.location).not.toBe(errorLocation('rate_limited'));
      }
    }

    async function open(trustProxyHops: number) {
      limited = await createTestApp({ origins: {}, trustProxyHops });
    }

    const get = (path: string, ip: string) =>
      api('get', path, { target: limited, ip });

    it('allows 300 requests a minute across the whole API', async () => {
      await open(0);
      const first = await statuses(299, (index) =>
        get('/api/health', `203.0.113.${index % 200}`),
      );
      expect(new Set(first)).toEqual(new Set([200]));
      expect((await get('/api/auth/me', '203.0.113.1')).status).toBe(401);
      const beyond = await get('/api/health', '203.0.113.1');
      expect(beyond.status).toBe(429);
      expect(beyond.body).toEqual({ error: 'Too many requests' });
      for (const path of ['/api/auth/github', CALLBACK]) {
        expectRateLimited(await get(path, '203.0.113.1'));
      }
    });

    it('allows only 60 sign-in requests a minute', async () => {
      await open(0);
      await expectAllowed(60, (index) =>
        get(index % 2 ? CALLBACK : '/api/auth/github', '203.0.113.1'),
      );
      for (const path of ['/api/auth/github', CALLBACK]) {
        expectRateLimited(await get(path, '203.0.113.1'));
      }
      expect((await get('/api/health', '203.0.113.1')).status).toBe(200);
    });

    it('ignores X-Forwarded-For without a proxy', async () => {
      await open(0);
      await expectAllowed(60, (index) =>
        get('/api/auth/github', `203.0.113.${index}`),
      );
      expectRateLimited(await get('/api/auth/github', '203.0.113.60'));
    });

    it('counts the address written by the proxy, and only that one', async () => {
      await open(1);
      await expectAllowed(60, (index) =>
        get('/api/auth/github', `192.0.2.${index}, 203.0.113.7`),
      );
      expectRateLimited(
        await get('/api/auth/github', '192.0.2.60, 203.0.113.7'),
      );
      const other = await get('/api/auth/github', '203.0.113.8');
      expect(other.headers.location).toContain('https://github.com/');
    });

    it('neither limits nor blocks portfolios and projects', async () => {
      await open(0);
      const hosts = [
        'localhost:3000',
        'abcdefgh12345678.projects.localhost:3000',
      ];
      for (const host of hosts) {
        const sent = await statuses(301, () =>
          request(limited.getHttpServer()).get('/nobody').set('Host', host),
        );
        expect(new Set(sent)).toEqual(new Set([404]));
      }
      expect((await get('/api/health', '203.0.113.1')).status).toBe(200);
    });
  });
});
