import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { GithubUnavailableException } from '../../common/exceptions/auth/github-unavailable.exception.js';
import { InvalidCodeException } from '../../common/exceptions/auth/invalid-code.exception.js';
import { GithubClient } from './github-client.service.js';

const TOKEN = 'gho_token_that_must_stay_secret';
const CLIENT_SECRET = 'client-secret-of-the-test';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

interface Answers {
  token?: () => Response;
  user?: () => Response;
  emails?: () => Response;
}

describe('GithubClient', () => {
  const client = new GithubClient(
    new ConfigService({
      GITHUB_CLIENT_ID: 'client-id-of-the-test',
      GITHUB_CLIENT_SECRET: CLIENT_SECRET,
    }),
    {
      appName: 'Example',
      isProduction: false,
      app: new URL('http://localhost:5173'),
      site: new URL('http://site.localhost:3000'),
      projects: new URL('http://projects.localhost:3000'),
    },
  );
  let logged: unknown[][];
  let calls: [string, RequestInit][];

  function github({
    token = () => json({ access_token: TOKEN }),
    user = () => json({ id: 7, login: 'ada' }),
    emails = () =>
      json([{ email: 'ada@example.org', primary: true, verified: true }]),
  }: Answers = {}) {
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      calls.push([url, init]);
      return Promise.resolve().then(() => {
        if (url.endsWith('/login/oauth/access_token')) {
          return token();
        }
        return url.endsWith('/user') ? user() : emails();
      });
    });
  }

  beforeEach(() => {
    calls = [];
    logged = [];
    vi.spyOn(Logger.prototype, 'warn').mockImplementation((...args) => {
      logged.push(args);
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('builds the authorization address with PKCE', () => {
    const url = new URL(client.authorizationUrl('the-state', 'the-verifier'));
    expect(url.origin + url.pathname).toBe(
      'https://github.com/login/oauth/authorize',
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: 'client-id-of-the-test',
      redirect_uri: 'http://localhost:5173/api/auth/github/callback',
      scope: 'user:email',
      state: 'the-state',
      code_challenge: createHash('sha256')
        .update('the-verifier')
        .digest('base64url'),
      code_challenge_method: 'S256',
    });
  });

  it('returns the identity and calls GitHub as documented', async () => {
    github();
    expect(await client.authenticate('the-code', 'the-verifier')).toEqual({
      id: 7,
      login: 'ada',
      verifiedEmail: 'ada@example.org',
    });
    expect(calls.map(([url]) => url)).toEqual([
      'https://github.com/login/oauth/access_token',
      'https://api.github.com/user',
      'https://api.github.com/user/emails?per_page=100',
    ]);
    expect(JSON.parse(calls[0][1].body as string)).toEqual({
      client_id: 'client-id-of-the-test',
      client_secret: CLIENT_SECRET,
      code: 'the-code',
      redirect_uri: 'http://localhost:5173/api/auth/github/callback',
      code_verifier: 'the-verifier',
    });
    expect(calls[1][1].headers).toEqual({
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${TOKEN}`,
      'User-Agent': 'Example',
      'X-GitHub-Api-Version': '2022-11-28',
    });
    for (const [, init] of calls) {
      expect(init.redirect).toBe('error');
      expect(init.signal).toBeInstanceOf(AbortSignal);
    }
  });

  it.each([
    [[{ email: 'a@example.org', primary: true, verified: false }]],
    [
      [
        { email: 'a@example.org', primary: true, verified: false },
        { email: 'b@example.org', primary: false, verified: true },
      ],
    ],
    [[{ email: 'a@example.org', primary: 'true', verified: 'true' }]],
    [[]],
  ])('takes no e-mail but the primary verified one (%j)', async (entries) => {
    github({ emails: () => json(entries) });
    const identity = await client.authenticate('code', 'verifier');
    expect(identity.verifiedEmail).toBeNull();
  });

  it('reports a bad code as such', async () => {
    github({ token: () => json({ error: 'bad_verification_code' }) });
    await expect(client.authenticate('code', 'verifier')).rejects.toThrow(
      InvalidCodeException,
    );
    expect(logged).toEqual([['invalid_code: bad_verification_code']]);
  });

  const failure = (error: Error) => () => {
    throw error;
  };

  it.each<[string, Answers, string]>([
    [
      'another OAuth error',
      { token: () => json({ error: 'incorrect_client_credentials' }) },
      'incorrect_client_credentials',
    ],
    [
      'an unreadable error name',
      { token: () => json({ error: `${TOKEN} <b>` }) },
      'unknown error',
    ],
    ['a server error', { token: () => json({}, 500) }, 'status 500'],
    ['a refused API call', { user: () => json({}, 401) }, 'status 401'],
    ['a refused scope', { emails: () => json({}, 403) }, 'status 403'],
    [
      'a secondary rate limit',
      {
        user: () => json({ message: `secondary rate limit ${TOKEN}` }, 403),
      },
      'status 403',
    ],
    [
      'an unreadable refusal',
      { user: () => new Response('<html>', { status: 403 }) },
      'status 403, unreadable answer',
    ],
    [
      'a network failure',
      { token: failure(new TypeError(`fetch failed ${CLIENT_SECRET}`)) },
      'no answer',
    ],
    [
      'a timeout',
      { user: failure(new DOMException(TOKEN, 'TimeoutError')) },
      'no answer',
    ],
    [
      'an answer that is not JSON',
      { token: () => new Response('<html>') },
      'status 200, unreadable answer',
    ],
    ['an empty answer', { token: () => json(null) }, 'malformed answer'],
    ['no token', { token: () => json({}) }, 'malformed answer'],
    [
      'a text identifier',
      { user: () => json({ id: '7', login: 'ada' }) },
      'malformed answer',
    ],
    [
      'an unsafe identifier',
      { user: () => json({ id: 2 ** 53, login: 'ada' }) },
      'malformed answer',
    ],
    [
      'an empty login',
      { user: () => json({ id: 7, login: '' }) },
      'malformed answer',
    ],
    [
      'an oversized login',
      { user: () => json({ id: 7, login: 'a'.repeat(65) }) },
      'malformed answer',
    ],
    [
      'an oversized e-mail',
      {
        emails: () =>
          json([{ email: 'a'.repeat(255), primary: true, verified: true }]),
      },
      'malformed answer',
    ],
    [
      'e-mails that are not a list',
      { emails: () => json({}) },
      'malformed answer',
    ],
  ])('reports %s as GitHub being unavailable', async (_, answers, detail) => {
    github(answers);
    await expect(client.authenticate('code', 'verifier')).rejects.toThrow(
      GithubUnavailableException,
    );
    expect(logged).toEqual([[`github_unavailable: ${detail}`]]);
  });
});
