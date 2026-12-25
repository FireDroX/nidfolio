import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ArchiveTooLargeException } from '../../common/exceptions/archives/archive-too-large.exception.js';
import { GithubOutageException } from '../../common/exceptions/projects/github-outage.exception.js';
import { GithubRateLimitedException } from '../../common/exceptions/projects/github-rate-limited.exception.js';
import { GithubTimeoutException } from '../../common/exceptions/projects/github-timeout.exception.js';
import { InvalidRequestException } from '../../common/exceptions/validation/invalid-request.exception.js';
import { GithubRepositoriesClient } from './github-repositories-client.service.js';

const CLIENT_SECRET = 'client-secret-of-the-test';
const BASIC = Buffer.from(`client-id-of-the-test:${CLIENT_SECRET}`).toString(
  'base64',
);
const API = 'https://api.github.com';
const REPOS = `${API}/users/ada/repos?type=owner&sort=pushed&per_page=100&page=`;

const json = (body: unknown, status = 200, headers?: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers });

function repository(id: number, changes: object = {}) {
  return {
    id,
    name: `repo-${id}`,
    description: 'A game',
    language: 'TypeScript',
    html_url: `https://github.com/ada/repo-${id}`,
    homepage: 'https://example.com',
    fork: false,
    pushed_at: '2026-12-01T10:00:00Z',
    private: false,
    owner: { id: 7, login: 'ada' },
    ...changes,
  };
}

function repositories(count: number, from = 1) {
  return Array.from({ length: count }, (_, index) => repository(from + index));
}

type Answer = (url: string) => Response;

describe('GithubRepositoriesClient', () => {
  let client: GithubRepositoriesClient;
  let calls: [string, RequestInit][];
  let logged: unknown[][];
  let signal: AbortSignal;

  function github(answer: Answer) {
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      calls.push([url, init]);
      return Promise.resolve().then(() => answer(url));
    });
  }

  function account(pages: unknown[][], link?: string): Answer {
    return (url) => {
      if (url === `${API}/user/7`) {
        return json({ id: 7, login: 'ada' });
      }
      const page = Number(new URL(url).searchParams.get('page'));
      return json(pages[page - 1], 200, link ? { link } : undefined);
    };
  }

  function single(answer: object, languages: unknown = {}): Answer {
    return (url) =>
      url.endsWith('/languages') ? json(languages) : json(answer);
  }

  const urls = () => calls.map(([url]) => url);
  const find = () => client.findPublicRepository('7', 11, signal);
  const list = () => client.listPublicRepositories('7');

  beforeEach(() => {
    client = new GithubRepositoriesClient(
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
    calls = [];
    logged = [];
    signal = new AbortController().signal;
    vi.spyOn(Logger.prototype, 'warn').mockImplementation((...args) => {
      logged.push(args);
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('lists the repositories with the credentials of the application', async () => {
    github(account([[repository(1, { pushed_at: null })]]));
    await expect(list()).resolves.toStrictEqual({
      repositories: [
        {
          id: 1,
          name: 'repo-1',
          description: 'A game',
          language: 'TypeScript',
          url: 'https://github.com/ada/repo-1',
          homepage: 'https://example.com',
          fork: false,
          pushedAt: null,
        },
      ],
      truncated: false,
    });
    expect(urls()).toEqual([`${API}/user/7`, `${REPOS}1`]);
    for (const [, init] of calls) {
      expect(init.headers).toEqual({
        Accept: 'application/vnd.github+json',
        Authorization: `Basic ${BASIC}`,
        'User-Agent': 'Example',
        'X-GitHub-Api-Version': '2022-11-28',
      });
      expect(init.redirect).toBe('error');
      expect(init.signal).toBeInstanceOf(AbortSignal);
    }
  });

  it('encodes the login it was given', async () => {
    github((url) =>
      url === `${API}/user/7` ? json({ login: '../a?b' }) : json([]),
    );
    await list();
    expect(urls()[1]).toContain(`${API}/users/..%2Fa%3Fb/repos?`);
  });

  it('keeps only the public repositories of the account', async () => {
    github(
      account([
        [
          repository(1),
          repository(2, { private: true }),
          repository(3, { owner: { id: 8, login: 'ada' } }),
        ],
      ]),
    );
    const { repositories: listed } = await list();
    expect(listed.map(({ id }) => id)).toEqual([1]);
  });

  it('gives an empty list for an account GitHub no longer knows', async () => {
    github(() => json({}, 404));
    await expect(list()).resolves.toEqual({
      repositories: [],
      truncated: false,
    });
    expect(urls()).toEqual([`${API}/user/7`]);
  });

  it('reads the pages until a short one', async () => {
    github(
      account([
        repositories(100),
        repositories(100, 101),
        repositories(20, 201),
      ]),
    );
    const { repositories: listed, truncated } = await list();
    expect(listed).toHaveLength(220);
    expect(truncated).toBe(false);
    expect(urls().slice(1)).toEqual([`${REPOS}1`, `${REPOS}2`, `${REPOS}3`]);
  });

  it.each([
    ['<https://api.github.com/x?page=6>; rel="next"', true],
    ['<https://api.github.com/x?page=4>; rel="prev"', false],
    [undefined, false],
  ])('stops at five pages (link: %j)', async (link, more) => {
    github(account(Array<unknown[]>(6).fill(repositories(100)), link));
    const { repositories: listed, truncated } = await list();
    expect(listed).toHaveLength(500);
    expect(truncated).toBe(more);
    expect(calls).toHaveLength(6);
  });

  it('reads one repository and its languages, the largest first', async () => {
    github(single(repository(11), { CSS: 5, TypeScript: 90, HTML: 20 }));
    await expect(find()).resolves.toMatchObject({
      id: 11,
      languages: ['TypeScript', 'HTML', 'CSS'],
    });
    expect(urls()).toEqual([
      `${API}/repositories/11`,
      `${API}/repositories/11/languages`,
    ]);
  });

  it.each([
    ['private', { private: true }],
    ["someone else's", { owner: { id: 8, login: 'bob' } }],
  ])('does not give a repository that is %s', async (_, changes) => {
    github(single(repository(11, changes)));
    await expect(find()).resolves.toBeNull();
    expect(calls).toHaveLength(1);
  });

  it.each<[string, number, object]>([
    ['not found', 404, {}],
    ['unavailable for legal reasons', 451, {}],
    ['blocked with a reason', 403, { block: { reason: 'tos' } }],
    ['blocked by name', 403, { message: 'Repository access blocked' }],
  ])(
    'does not give a repository answered as %s (%i)',
    async (_, status, body) => {
      github(() => json(body, status));
      await expect(find()).resolves.toBeNull();
      github((url) =>
        url.endsWith('/languages') ? json(body, status) : json(repository(11)),
      );
      await expect(find()).resolves.toBeNull();
      expect(logged).toEqual([]);
    },
  );

  it.each<[string, unknown]>([
    ['nothing', null],
    ['a list', []],
    ['no owner', repository(11, { owner: null })],
    ['a text owner id', repository(11, { owner: { id: '7' } })],
    ['no visibility', repository(11, { private: undefined })],
    ['a text id', repository(11, { id: '11' })],
    ['an unsafe id', repository(11, { id: 2 ** 53 })],
    ['an empty name', repository(11, { name: '' })],
    ['a numeric description', repository(11, { description: 4 })],
    ['a numeric language', repository(11, { language: 4 })],
    ['no homepage', repository(11, { homepage: undefined })],
    ['a text fork', repository(11, { fork: 'false' })],
    ['a broken date', repository(11, { pushed_at: 'yesterday' })],
    ['another host', repository(11, { html_url: 'https://evil.com/a' })],
    [
      'an oversized address',
      repository(11, { html_url: `https://github.com/${'a'.repeat(482)}` }),
    ],
  ])('takes a repository with %s as an outage', async (_, answer) => {
    github(() => json(answer));
    await expect(find()).rejects.toThrow(GithubOutageException);
    expect(logged).toEqual([['github_unavailable: malformed answer']]);
  });

  it.each<[string, Answer]>([
    [
      'languages that are not numbers',
      single(repository(11), { TypeScript: '1' }),
    ],
    ['languages that are a list', single(repository(11), ['TypeScript'])],
  ])('takes %s as an outage', async (_, answer) => {
    github(answer);
    await expect(find()).rejects.toThrow(GithubOutageException);
  });

  it.each<[string, Answer]>([
    ['a list that is not one', account([{} as unknown[]])],
    ['a login that is not one', () => json({ login: 7 })],
    ['a failed page', (url) => json({ login: 'ada' }, url === REPOS ? 1 : 200)],
  ])('takes %s as an outage', async (_, answer) => {
    github(answer);
    await expect(list()).rejects.toThrow(GithubOutageException);
  });

  const failing = (error: Error) => () => {
    throw error;
  };

  const cutBody = (status: number) => () =>
    new Response(
      new ReadableStream({
        start: (controller) =>
          controller.error(new DOMException(BASIC, 'TimeoutError')),
      }),
      { status },
    );

  const secondaryLimit = () =>
    json(
      { message: `You have exceeded a secondary rate limit. ${CLIENT_SECRET}` },
      403,
      { 'x-ratelimit-remaining': '4200' },
    );

  it.each<[string, Answer, new () => Error, string]>([
    [
      'a server error',
      () => json({ message: CLIENT_SECRET }, 500),
      GithubOutageException,
      'github_unavailable: status 500',
    ],
    [
      'refused credentials',
      () => json({}, 401),
      GithubOutageException,
      'github_unavailable: status 401',
    ],
    [
      'a network failure',
      failing(new TypeError(`fetch failed ${BASIC}`)),
      GithubOutageException,
      'github_unavailable: no answer',
    ],
    [
      'an answer that is not JSON',
      () => new Response('<html>'),
      GithubOutageException,
      'github_unavailable: status 200, unreadable answer',
    ],
    [
      'no answer in time',
      failing(new DOMException(BASIC, 'TimeoutError')),
      GithubTimeoutException,
      'github_timeout: no answer',
    ],
    [
      'an answer cut by the time limit',
      cutBody(200),
      GithubTimeoutException,
      'github_timeout: status 200, unreadable answer',
    ],
    [
      'a refusal cut by the time limit',
      cutBody(403),
      GithubTimeoutException,
      'github_timeout: status 403, unreadable answer',
    ],
    [
      'a refusal that is not JSON',
      () => new Response('<html>', { status: 403 }),
      GithubOutageException,
      'github_unavailable: status 403, unreadable answer',
    ],
    [
      'a refusal it does not know',
      () => json({ message: CLIENT_SECRET, block: null }, 403),
      GithubOutageException,
      'github_unavailable: status 403',
    ],
    [
      'an empty refusal',
      () => json(null, 403),
      GithubOutageException,
      'github_unavailable: status 403',
    ],
    [
      'too many requests',
      () => json({}, 429),
      GithubRateLimitedException,
      'github_rate_limited: status 429',
    ],
    [
      'an exhausted quota',
      () => json({}, 403, { 'x-ratelimit-remaining': '0' }),
      GithubRateLimitedException,
      'github_rate_limited: status 403',
    ],
    [
      'a secondary limit with a delay',
      () => json({}, 403, { 'retry-after': '5' }),
      GithubRateLimitedException,
      'github_rate_limited: status 403',
    ],
    [
      'a secondary limit told by its message',
      secondaryLimit,
      GithubRateLimitedException,
      'github_rate_limited: status 403',
    ],
    [
      'an abuse detection',
      () =>
        json(
          { message: 'You have triggered an abuse detection mechanism' },
          403,
        ),
      GithubRateLimitedException,
      'github_rate_limited: status 403',
    ],
  ])('reports %s, without any secret', async (_, answer, error, line) => {
    github(answer);
    await expect(find()).rejects.toThrow(error);
    expect(calls).toHaveLength(1);
    expect(logged).toEqual([[line]]);
  });

  it.each<[string, Answer, () => Promise<unknown>]>([
    ['the repository', secondaryLimit, () => find()],
    [
      'the languages',
      (url) =>
        url.endsWith('/languages') ? secondaryLimit() : json(repository(11)),
      () => find(),
    ],
    [
      'the list',
      (url) =>
        url === `${API}/user/7` ? json({ login: 'ada' }) : secondaryLimit(),
      () => list(),
    ],
  ])(
    'pauses for a minute after a secondary limit on %s',
    async (_, answer, call) => {
      vi.useFakeTimers({ now: 1_800_000_000_000 });
      github(answer);
      await expect(call()).rejects.toThrow(GithubRateLimitedException);
      const made = calls.length;

      github(account([[]]));
      vi.advanceTimersByTime(59_999);
      await expect(list()).rejects.toThrow(GithubRateLimitedException);
      expect(calls).toHaveLength(made);

      vi.advanceTimersByTime(1);
      await expect(list()).resolves.toMatchObject({ repositories: [] });
    },
  );

  it('combines its time limit with the one of the caller', async () => {
    const controller = new AbortController();
    controller.abort();
    signal = controller.signal;
    github(single(repository(11)));
    await find();
    expect(calls[0][1].signal!.aborted).toBe(true);
  });

  it.each<[string, () => Record<string, string>, number]>([
    ['the delay GitHub asks for', () => ({ 'retry-after': '30' }), 30_000],
    [
      'the reset of the quota',
      () => ({
        'x-ratelimit-remaining': '0',
        'x-ratelimit-reset': String(Date.now() / 1000 + 120),
      }),
      120_000,
    ],
    ['a minute when nothing is said', () => ({}), 60_000],
    [
      'a minute when quota remains',
      () => ({
        'x-ratelimit-remaining': '12',
        'x-ratelimit-reset': String(Date.now() / 1000 + 3600),
      }),
      60_000,
    ],
    ['an hour at most', () => ({ 'retry-after': '86400' }), 3_600_000],
  ])('stops calling GitHub for %s', async (_, headers, pause) => {
    vi.useFakeTimers({ now: 1_800_000_000_000 });
    github(() => json({}, 429, headers()));
    await expect(find()).rejects.toThrow(GithubRateLimitedException);

    github(account([[]]));
    vi.advanceTimersByTime(pause - 1);
    await expect(list()).rejects.toThrow(GithubRateLimitedException);
    await expect(find()).rejects.toThrow(GithubRateLimitedException);
    expect(calls).toHaveLength(1);

    vi.advanceTimersByTime(1);
    await expect(list()).resolves.toMatchObject({ repositories: [] });
    expect(calls).toHaveLength(3);
  });

  describe('site folders and archive', () => {
    const ARCHIVE = 'https://codeload.github.com/ada/repo-11/zip/HEAD';
    let directory: string;

    const folders = () => client.findSiteFolders('7', 11, signal);
    const download = (maxBytes = 100) =>
      client.downloadArchive(
        '7',
        11,
        join(directory, 'a.zip'),
        maxBytes,
        signal,
      );
    const tree = (paths: string[], truncated = false) => ({
      tree: paths.map((path) => ({ path, type: 'blob' })),
      truncated,
    });

    function hosting(answer: Response, details: object = {}) {
      github((url) =>
        url === `${API}/repositories/11`
          ? json(repository(11, details))
          : answer,
      );
    }

    beforeEach(async () => {
      directory = await mkdtemp(join(tmpdir(), 'client-'));
    });

    afterEach(async () => {
      await rm(directory, { recursive: true, force: true });
    });

    it('lists the folders that hold an index.html, the usual ones first', async () => {
      hosting(
        json(
          tree([
            'index.html',
            'a/b/index.html',
            'z/index.html',
            'public/index.html',
            'docs/index.html',
            '.github/index.html',
            'node_modules/x/index.html',
            'src/main.ts',
          ]),
        ),
      );
      await expect(folders()).resolves.toEqual({
        folders: ['docs', 'public', '', 'z', 'a/b'],
        truncated: false,
      });
      expect(urls()[1]).toBe(
        `${API}/repositories/11/git/trees/HEAD?recursive=1`,
      );
    });

    it('caps the list and says so', async () => {
      hosting(
        json(tree(Array.from({ length: 101 }, (_, n) => `f${n}/index.html`))),
      );
      const found = await folders();
      expect(found?.folders).toHaveLength(100);
      expect(found?.truncated).toBe(true);
    });

    it.each([404, 409])('has no folder when the tree is a %s', async (code) => {
      hosting(json({}, code));
      await expect(folders()).resolves.toEqual({
        folders: [],
        truncated: false,
      });
    });

    it.each([
      ['private', { private: true }],
      ['of another account', { owner: { id: 8 } }],
    ])('reads nothing more of a repository %s', async (_, details) => {
      hosting(json(tree(['index.html'])), details);
      await expect(folders()).resolves.toBeNull();
      await expect(download()).resolves.toBeNull();
      expect(urls()).toEqual(Array(2).fill(`${API}/repositories/11`));
    });

    it('refuses a malformed tree', async () => {
      hosting(json({ tree: [{ path: 1, type: 'blob' }], truncated: false }));
      await expect(folders()).rejects.toThrow(GithubOutageException);
    });

    it('downloads from an address of its own, without credentials', async () => {
      hosting(new Response('archive'));
      await expect(download()).resolves.toEqual({
        url: 'https://github.com/ada/repo-11',
      });
      const [url, init] = calls[1];
      expect(url).toBe(ARCHIVE);
      expect(init.headers).toEqual({ 'User-Agent': 'Example' });
      expect(init.redirect).toBe('error');
      await expect(readFile(join(directory, 'a.zip'), 'utf8')).resolves.toBe(
        'archive',
      );
    });

    it.each([
      'https://github.com/ada/..',
      'https://github.com/ada/repo/more',
      'https://github.com/ada/repo?x',
    ])('does not build an address from %s', async (url) => {
      hosting(new Response('archive'), { html_url: url });
      await expect(download()).rejects.toThrow(GithubOutageException);
      expect(calls).toHaveLength(1);
    });

    it('stops past the size limit', async () => {
      hosting(new Response('archive'));
      await expect(download(3)).rejects.toThrow(ArchiveTooLargeException);
    });

    it.each([
      [429, GithubRateLimitedException],
      [500, GithubOutageException],
    ])('reports a %s of the download', async (code, error) => {
      hosting(new Response(null, { status: code }));
      await expect(download()).rejects.toThrow(error);
    });

    describe('given up by the client', () => {
      const reason = new InvalidRequestException('Incomplete upload', 'file');
      const refuse = () => {
        throw reason;
      };

      it.each<[string, Answer]>([
        ['the repository is read', refuse],
        [
          'the archive is requested',
          (url) => (url === ARCHIVE ? refuse() : json(repository(11))),
        ],
        [
          'the archive is downloaded',
          (url) =>
            url === ARCHIVE
              ? new Response(
                  new ReadableStream({ start: (body) => body.error(reason) }),
                )
              : json(repository(11)),
        ],
      ])('reports no outage while %s', async (_step, answer) => {
        const warn = vi.spyOn(Logger.prototype, 'warn');
        github(answer);
        await expect(download()).rejects.toBe(reason);
        expect(warn).not.toHaveBeenCalled();
      });
    });

    it('finds nothing when the archive is missing', async () => {
      hosting(new Response(null, { status: 404 }));
      await expect(download()).resolves.toBeNull();
    });
  });
});
