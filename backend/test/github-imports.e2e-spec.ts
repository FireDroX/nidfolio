import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { Plan } from '../src/plans/entities/plan.entity.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import type { GithubImportResponseDto } from '../src/projects/dto/github-import-response.dto.js';
import type { GithubRepositoriesResponseDto } from '../src/projects/dto/github-repositories-response.dto.js';
import { Project } from '../src/projects/entities/project.entity.js';
import { OauthAccount } from '../src/users/entities/oauth-account.entity.js';
import { User } from '../src/users/entities/user.entity.js';
import { createTestApp } from './support/create-test-app.js';
import {
  type FakeFailure,
  FakeGithub,
  type FakeRepository,
  profile,
  repository,
} from './support/fake-github.js';
import { signIn } from './support/sign-in.js';
import { openTestDatabase } from './support/test-database.js';

const APP = 'http://app.localhost:5173';
const PROJECTS = '/api/portfolio/projects';
const GITHUB = `${PROJECTS}/github`;
const PARALLEL = 10;

const NOT_FOUND = 'Repository not found';
const IMPORTED = 'Repository already imported';
const LIMIT = 'Project limit reached';
const RATE_LIMITED = 'GitHub rate limit reached, try again later';
const FAILURES: [FakeFailure, string][] = [
  ['rate_limit', RATE_LIMITED],
  ['timeout', 'GitHub took too long to answer'],
  ['status', 'GitHub is unavailable'],
  ['forbidden', 'GitHub is unavailable'],
  ['network', 'GitHub is unavailable'],
];

interface Account {
  id: number;
  githubId: number;
  username: string;
  portfolioId: number;
  cookie: string;
}

describe('importing repositories from GitHub', () => {
  let app: NestExpressApplication;
  let database: DataSource;
  let plans: Plan[];
  let github: FakeGithub;
  let accounts = 0;
  let visitors = 0;
  let repositoryIds = 1000;
  let rewinds = 0;

  function api(
    method: 'get' | 'post',
    path: string,
    account?: Account,
    ip?: string,
  ): request.Test {
    visitors += 1;
    const test = request(app.getHttpServer())
      [method](path)
      .set('Host', 'app.localhost:5173')
      .set('Origin', APP)
      .set(
        'X-Forwarded-For',
        ip ?? `10.0.${Math.floor(visitors / 250)}.${visitors % 250}`,
      );
    return account ? test.set('Cookie', account.cookie) : test;
  }

  async function signUp(): Promise<Account> {
    accounts += 1;
    const githubId = accounts;
    const username = `importer-${githubId}`;
    const email = `${username}@example.org`;
    const cookie = await signIn(
      app,
      github,
      profile(githubId, username, email),
      `10.1.${Math.floor(githubId / 250)}.${githubId % 250}`,
    );
    const { id } = await database.manager.findOneByOrFail(User, { email });
    return { id, githubId, username, cookie, portfolioId: 0 };
  }

  async function createAccount(): Promise<Account> {
    const account = await signUp();
    await api('post', '/api/portfolio', account)
      .send({ username: account.username, template: 'minimal' })
      .expect(201);
    const { id } = await database.manager.findOneByOrFail(Portfolio, {
      userId: account.id,
    });
    return { ...account, portfolioId: id };
  }

  function own(
    account: Account,
    changes: Partial<FakeRepository> = {},
  ): number {
    repositoryIds += 1;
    github.addRepositories(
      repository(repositoryIds, account.githubId, changes),
    );
    return repositoryIds;
  }

  function post(account: Account, repositories: unknown): request.Test {
    return api('post', GITHUB, account).send({ repositories });
  }

  async function importing(account: Account, ...ids: number[]) {
    const response = await post(account, ids);
    return {
      status: response.status,
      ...(response.body as GithubImportResponseDto),
    };
  }

  async function imported(account: Account, id: number) {
    const { results } = await importing(account, id);
    const [result] = results;
    if (!('project' in result)) {
      throw new Error(`Not imported: ${result.error}`);
    }
    return result.project;
  }

  async function list(account: Account) {
    const response = await api('get', GITHUB, account);
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    return response.body as GithubRepositoriesResponseDto;
  }

  async function listedIds(account: Account) {
    return (await list(account)).repositories.map(({ id }) => id);
  }

  function projectsOf(account: Account) {
    return database.manager.find(Project, {
      where: { portfolioId: account.portfolioId },
      order: { position: 'ASC' },
    });
  }

  function addLink(account: Account, name: string) {
    return api('post', PROJECTS, account).send({
      source: 'link',
      name,
      demoUrl: 'https://example.com/',
    });
  }

  function limitFreePlan(maxProjects: number | null) {
    return database.manager.update(Plan, { code: 'free' }, { maxProjects });
  }

  beforeAll(async () => {
    database = await openTestDatabase();
    plans = await database.manager.find(Plan);
    app = await createTestApp({ origins: {}, trustProxyHops: 1 });
    await app.listen(0);
  });

  beforeEach(async () => {
    github = new FakeGithub();
    vi.stubGlobal('fetch', github.fetch);
    await database.manager.deleteAll(User);
  });

  afterEach(async () => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    for (const { code, maxProjects } of plans) {
      await database.manager.update(Plan, { code }, { maxProjects });
    }
  });

  afterAll(async () => {
    await database.manager.deleteAll(User);
    await app.close();
    await database.destroy();
  });

  it.each(['get', 'post'] as const)(
    'requires a session and a portfolio to %s',
    async (method) => {
      const forged = { cookie: 'accessToken=forged' } as Account;
      for (const account of [undefined, forged]) {
        const response = await api(method, GITHUB, account);
        expect(response.status).toBe(401);
        expect(response.headers['cache-control']).toBe('no-store');
      }
      const account = await signUp();
      const response = await api(method, GITHUB, account).send({
        repositories: [1],
      });
      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: 'Portfolio not found' });
      expect(github.repositoryCalls).toEqual([]);
    },
  );

  it('asks for a linked GitHub account', async () => {
    const account = await createAccount();
    await database.manager.delete(OauthAccount, { userId: account.id });
    for (const response of [
      await api('get', GITHUB, account),
      await post(account, [1]),
    ]) {
      expect(response.status).toBe(409);
      expect(response.body).toEqual({ error: 'No GitHub account linked' });
    }
    expect(github.repositoryCalls).toEqual([]);
  });

  it('lists the public repositories of the session, latest first', async () => {
    const [account, other] = [await createAccount(), await createAccount()];
    const old = own(account, {
      name: 'old',
      description: null,
      language: null,
      pushedAt: '2024-01-01T00:00:00Z',
    });
    const recent = own(account, { fork: true });
    own(account, { private: true });
    own(other);

    const response = await api(
      'get',
      `${GITHUB}?username=${other.username}&login=${other.username}`,
      account,
    );

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).toStrictEqual({
      repositories: [
        {
          id: recent,
          name: `repo-${recent}`,
          description: 'A game',
          language: 'TypeScript',
          url: `https://github.com/${account.username}/repository-${recent}`,
          fork: true,
          pushedAt: '2026-12-01T10:00:00Z',
          imported: false,
        },
        {
          id: old,
          name: 'old',
          description: null,
          language: null,
          url: `https://github.com/${account.username}/repository-${old}`,
          fork: false,
          pushedAt: '2024-01-01T00:00:00Z',
          imported: false,
        },
      ],
      truncated: false,
    });
  });

  it('lists 500 repositories at most and says when there are more', async () => {
    const [account, exact] = [await createAccount(), await createAccount()];
    for (let count = 0; count < 501; count += 1) {
      own(account);
      if (count < 500) {
        own(exact);
      }
    }
    for (const [owner, truncated] of [
      [account, true],
      [exact, false],
    ] as const) {
      const listed = await list(owner);
      expect(listed.repositories).toHaveLength(500);
      expect(listed.truncated).toBe(truncated);
    }
  });

  it('finds the account by its identifier after a change of login', async () => {
    const [account, taker] = [await createAccount(), await createAccount()];
    const mine = own(account);
    github.rename(account.githubId, 'renamed');
    github.rename(taker.githubId, account.username);
    const theirs = own(taker);

    expect(await listedIds(account)).toEqual([mine]);
    await expect(imported(account, mine)).resolves.toMatchObject({
      repoUrl: `https://github.com/renamed/repository-${mine}`,
    });
    expect(await importing(account, theirs)).toMatchObject({ status: 404 });
  });

  it('refuses what is private, deleted, blocked or someone else’s', async () => {
    const [account, other] = [await createAccount(), await createAccount()];
    const hidden = own(account);
    const deleted = own(account);
    const blocked = own(account, { blocked: true });
    const theirs = own(other);
    await list(account);
    github.addRepositories(
      repository(hidden, account.githubId, { private: true }),
    );
    github.removeRepository(deleted);

    const ids = [hidden, deleted, blocked, theirs, 999_999];
    const { status, error, results } = await importing(account, ...ids);

    expect(status).toBe(404);
    expect(error).toBe(NOT_FOUND);
    expect(results).toEqual(
      ids.map((id) => ({ id, status: 404, error: NOT_FOUND })),
    );
    expect(await projectsOf(account)).toEqual([]);
  });

  it.each<[object, string | undefined]>([
    [{ repositories: [1], login: 'ada' }, 'login'],
    [{ repositories: [1], username: 'ada' }, 'username'],
    [{}, 'repositories'],
    [{ repositories: [] }, 'repositories'],
    [{ repositories: 1 }, 'repositories'],
    [{ repositories: ['1'] }, 'repositories'],
    [{ repositories: ['ada/orbite'] }, 'repositories'],
    [{ repositories: [0] }, 'repositories'],
    [{ repositories: [1.5] }, 'repositories'],
    [{ repositories: [2 ** 53] }, 'repositories'],
    [{ repositories: [1, 1] }, 'repositories'],
    [
      { repositories: Array.from({ length: 31 }, (_, i) => i + 1) },
      'repositories',
    ],
  ])('refuses the request %j', async (body, field) => {
    const account = await createAccount();
    const response = await api('post', GITHUB, account).send(body);
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ field });
    expect(github.repositoryCalls).toEqual([]);
  });

  it('makes a project of a repository', async () => {
    const account = await createAccount();
    await database.manager.update(Portfolio, account.portfolioId, {
      defaultLocale: 'en',
    });
    const id = own(account, {
      name: 'Orbite',
      description: 'A game in orbit.',
      homepage: 'https://example.com/orbite',
      languages: { CSS: 5, TypeScript: 90 },
    });
    await list(account);
    github.repositoryCalls.length = 0;

    const response = await post(account, [id]);

    expect(response.status).toBe(201);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(github.repositoryCalls).toEqual([
      `/repositories/${id}`,
      `/repositories/${id}/languages`,
    ]);
    const [stored] = await projectsOf(account);
    expect(stored.githubRepoId).toBe(String(id));
    expect(response.body).toStrictEqual({
      results: [
        {
          id,
          status: 201,
          project: {
            publicId: stored.publicId,
            slug: 'orbite',
            name: 'Orbite',
            description: { en: 'A game in orbit.' },
            type: null,
            source: 'github',
            stack: ['TypeScript', 'CSS'],
            contributors: [],
            repoUrl: `https://github.com/${account.username}/repository-${id}`,
            demoUrl: 'https://example.com/orbite',
            url: `http://localhost:3000/${account.username}/projects/orbite`,
            playable: false,
            imageVersion: null,
            published: true,
            featured: false,
            createdAt: expect.any(String) as string,
            updatedAt: expect.any(String) as string,
          },
        },
      ],
    });
    expect((await list(account)).repositories).toMatchObject([
      { imported: true },
    ]);
  });

  it.each([
    'http://example.com',
    'https://user:secret@example.com',
    'example.com',
    `https://example.com/${'a'.repeat(500)}`,
    '',
  ])('takes no demo address from %j', async (homepage) => {
    const account = await createAccount();
    const project = await imported(account, own(account, { homepage }));
    expect(project.demoUrl).toBeNull();
  });

  it('cuts the texts of GitHub and lives without a description', async () => {
    const account = await createAccount();
    const long = own(account, {
      name: `${'n'.repeat(119)}🚀🚀`,
      description: '🚀'.repeat(6000),
      languages: Object.fromEntries(
        Array.from({ length: 25 }, (_, i) => [
          `${i}-${'l'.repeat(50)}`,
          100 - i,
        ]),
      ),
    });
    const bare = own(account, { description: null, languages: {} });

    const cut = await imported(account, long);
    expect(cut.name).toBe(`${'n'.repeat(119)}🚀`);
    expect(cut.description).toEqual({ fr: '🚀'.repeat(5000) });
    expect(cut.stack).toHaveLength(20);
    expect(cut.stack[0]).toBe(`0-${'l'.repeat(38)}`);
    await expect(imported(account, bare)).resolves.toMatchObject({
      description: {},
      stack: [],
    });
  });

  it('shows the HTML of GitHub as text on the public page', async () => {
    const account = await createAccount();
    const project = await imported(
      account,
      own(account, {
        name: '<img src=x onerror=alert(1)>',
        description: '<script>alert(2)</script>',
        languages: { '<b>bold</b>': 1 },
      }),
    );
    await database.manager.update(Portfolio, account.portfolioId, {
      status: 'published',
    });

    const page = await request(app.getHttpServer())
      .get(`/${account.username}/projects/${project.slug}`)
      .set('Host', 'localhost:3000')
      .expect(200);

    expect(page.text).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(page.text).toContain('&lt;script&gt;alert(2)&lt;/script&gt;');
    expect(page.text).toContain('&lt;b&gt;bold&lt;/b&gt;');
    expect(page.text).not.toContain('<img src=x');
    expect(page.text).not.toContain('<script>alert');
    expect(page.text).not.toContain('<b>bold');
  });

  it('refuses the same repository a second time', async () => {
    const account = await createAccount();
    const id = own(account);
    await imported(account, id);
    expect(await importing(account, id)).toEqual({
      status: 409,
      error: IMPORTED,
      results: [{ id, status: 409, error: IMPORTED }],
    });
    expect(await projectsOf(account)).toHaveLength(1);
  });

  it('makes one project of simultaneous imports of a repository', async () => {
    const account = await createAccount();
    const id = own(account);
    const responses = await Promise.all(
      Array.from({ length: PARALLEL }, () => importing(account, id)),
    );
    expect(responses.map(({ status }) => status).sort()).toEqual([
      201,
      ...Array<number>(PARALLEL - 1).fill(409),
    ]);
    expect(responses.filter(({ error }) => error === IMPORTED)).toHaveLength(
      PARALLEL - 1,
    );
    expect(await projectsOf(account)).toHaveLength(1);
  });

  it('never goes past the quota with simultaneous additions', async () => {
    const account = await createAccount();
    for (const name of ['a', 'b', 'c', 'd']) {
      await addLink(account, name).expect(201);
    }
    const ids = Array.from({ length: PARALLEL }, () => own(account));
    const responses = await Promise.all([
      ...ids.map((id) => post(account, [id])),
      addLink(account, 'e'),
    ]);
    expect(responses.map(({ status }) => status).sort()).toEqual([
      201,
      ...Array<number>(PARALLEL).fill(409),
    ]);
    for (const { status, body } of responses) {
      if (status === 409) {
        expect(body).toMatchObject({ error: LIMIT });
      }
    }
    expect(await projectsOf(account)).toHaveLength(5);
  });

  it('gives the result of each repository of a batch', async () => {
    const account = await createAccount();
    const known = own(account);
    await imported(account, known);
    const first = own(account);
    const hidden = own(account, { private: true });
    const last = own(account);

    const answer = await importing(account, hidden, first, known, last);

    expect(answer.status).toBe(201);
    expect(answer.error).toBeUndefined();
    expect(answer.results).toMatchObject([
      { id: hidden, status: 404, error: NOT_FOUND },
      { id: first, status: 201, project: { name: `repo-${first}` } },
      { id: known, status: 409, error: IMPORTED },
      { id: last, status: 201, project: { name: `repo-${last}` } },
    ]);
    expect(await projectsOf(account)).toHaveLength(3);
  });

  it('stops a batch when the plan is full', async () => {
    const account = await createAccount();
    await limitFreePlan(1);
    const ids = [own(account), own(account), own(account)];

    const { status, results } = await importing(account, ...ids);

    expect(status).toBe(201);
    expect(results).toMatchObject([
      { status: 201 },
      { id: ids[1], status: 409, error: LIMIT },
      { id: ids[2], status: 409, error: LIMIT },
    ]);
    expect(github.repositoryCalls).not.toContain(`/repositories/${ids[2]}`);
    expect(await projectsOf(account)).toHaveLength(1);
  });

  it.each(['', '/languages'])(
    'stops a batch at an outage of GitHub, with nothing half done (%j)',
    async (part) => {
      const account = await createAccount();
      const ids = [own(account), own(account), own(account)];
      github.repositoryFailure = {
        kind: 'status',
        path: `/repositories/${ids[1]}${part}`,
      };
      const error = 'GitHub is unavailable';

      const { status, results } = await importing(account, ...ids);

      expect(status).toBe(201);
      expect(results).toMatchObject([
        { status: 201, project: { stack: ['TypeScript'] } },
        { id: ids[1], status: 503, error },
        { id: ids[2], status: 503, error },
      ]);
      expect(github.repositoryCalls).not.toContain(`/repositories/${ids[2]}`);
      expect((await projectsOf(account)).map((p) => p.githubRepoId)).toEqual([
        String(ids[0]),
      ]);
    },
  );

  it.each(['', '/languages'])(
    'hides a repository GitHub blocks, and goes on (%j)',
    async (part) => {
      const account = await createAccount();
      const [blocked, next] = [own(account), own(account)];
      github.repositoryFailure = {
        kind: 'blocked',
        path: `/repositories/${blocked}${part}`,
      };

      const { results } = await importing(account, blocked, next);

      expect(results).toMatchObject([
        { id: blocked, status: 404, error: NOT_FOUND },
        { id: next, status: 201 },
      ]);
    },
  );

  function rewindClock() {
    rewinds += 1;
    const past = Date.now() - 600_000 + rewinds * 120_000;
    vi.useFakeTimers({ toFake: ['Date'], now: past });
  }

  async function expectPause(account: Account, id: number) {
    const calls = github.repositoryCalls.length;
    github.repositoryFailure = null;

    const listed = await api('get', GITHUB, account);
    expect(listed.status).toBe(503);
    expect(listed.body).toEqual({ error: RATE_LIMITED });
    expect(await importing(account, id)).toMatchObject({
      status: 503,
      error: RATE_LIMITED,
    });
    expect(github.repositoryCalls).toHaveLength(calls);

    vi.advanceTimersByTime(60_000);
    expect((await api('get', GITHUB, account)).status).toBe(200);
  }

  it.each(['', '/languages'])(
    'stops a batch and pauses on a secondary limit of GitHub (%j)',
    async (part) => {
      const account = await createAccount();
      const ids = [own(account), own(account), own(account)];
      github.repositoryFailure = {
        kind: 'secondary_limit',
        path: `/repositories/${ids[1]}${part}`,
      };
      rewindClock();

      const { status, results } = await importing(account, ...ids);

      expect(status).toBe(201);
      expect(results).toMatchObject([
        { status: 201 },
        { id: ids[1], status: 503, error: RATE_LIMITED },
        { id: ids[2], status: 503, error: RATE_LIMITED },
      ]);
      expect(github.repositoryCalls).not.toContain(`/repositories/${ids[2]}`);
      expect(await projectsOf(account)).toHaveLength(1);
      await expectPause(account, ids[2]);
    },
  );

  it('pauses on a secondary limit of GitHub met by the list', async () => {
    const account = await createAccount();
    const id = own(account);
    github.repositoryFailure = { kind: 'secondary_limit', path: '/users/' };
    rewindClock();

    const listed = await api('get', GITHUB, account);

    expect(listed.status).toBe(503);
    expect(listed.body).toEqual({ error: RATE_LIMITED });
    await expectPause(account, id);
  });

  it('does not let a name clash block an import', async () => {
    const account = await createAccount();
    const long = 'n'.repeat(60);
    await addLink(account, 'Orbite').expect(201);
    await addLink(account, long).expect(201);

    const short = await imported(account, own(account, { name: 'Orbite' }));
    const cut = await imported(account, own(account, { name: long }));

    expect(short.slug).toBe(`orbite-${short.publicId.slice(0, 8)}`);
    expect(cut.slug).toBe(`${'n'.repeat(51)}-${cut.publicId.slice(0, 8)}`);
  });

  it.each(FAILURES)(
    'answers 503 on a %s of GitHub, and keeps no failure',
    async (kind, error) => {
      const account = await createAccount();
      const id = own(account);
      github.repositoryFailure = { kind };

      const listed = await api('get', GITHUB, account);
      expect(listed.status).toBe(503);
      expect(listed.body).toEqual({ error });
      expect(await importing(account, id)).toEqual({
        status: 503,
        error,
        results: [{ id, status: 503, error }],
      });
      expect(github.repositoryCalls).toHaveLength(2);
      expect(await projectsOf(account)).toEqual([]);

      github.repositoryFailure = null;
      expect(await listedIds(account)).toEqual([id]);
    },
  );

  it('keeps the list in memory, not what is imported', async () => {
    const account = await createAccount();
    const id = own(account);
    await list(account);
    const calls = github.repositoryCalls.length;
    const added = own(account);

    expect(await listedIds(account)).toEqual([id]);
    expect(github.repositoryCalls).toHaveLength(calls);
    await imported(account, id);
    expect((await list(account)).repositories).toMatchObject([
      { id, imported: true },
    ]);
    await expect(imported(account, added)).resolves.toBeDefined();
  });

  it('limits the imports of an address to 10 a minute', async () => {
    const account = await createAccount();
    const attempt = () =>
      api('post', GITHUB, account, '203.0.113.9').send({ repositories: [1] });
    for (let count = 0; count < 10; count += 1) {
      await attempt().expect(404);
    }
    await attempt().expect(429);
  });

  it('keeps the client secret out of responses and logs', async () => {
    const account = await createAccount();
    const id = own(account);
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
    const responses: request.Response[] = [];
    for (const [kind] of FAILURES) {
      github.repositoryFailure = { kind };
      responses.push(await api('get', GITHUB, account));
      responses.push(await post(account, [id]));
    }
    github.repositoryFailure = null;
    responses.push(await api('get', GITHUB, account));
    responses.push(await post(account, [id]));
    vi.restoreAllMocks();

    expect(output.join('\n')).toContain('github_rate_limited: status 403');
    expect(output.join('\n')).toContain('github_timeout: no answer');
    expect(output.join('\n')).toContain('github_unavailable: status 502');
    const exposed = JSON.stringify([
      responses.map(({ headers, text }) => ({ headers, text })),
      output,
    ]);
    const secret = process.env.GITHUB_CLIENT_SECRET!;
    const basic = Buffer.from(
      `${process.env.GITHUB_CLIENT_ID}:${secret}`,
    ).toString('base64');
    expect(exposed).not.toContain(secret);
    expect(exposed).not.toContain(basic);
  });
});
