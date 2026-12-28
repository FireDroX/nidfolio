import { createHash, randomUUID } from 'node:crypto';

export interface FakeEmail {
  email: string;
  primary: boolean;
  verified: boolean;
}

export interface FakeProfile {
  id: number;
  login: string;
  emails: FakeEmail[];
}

export function profile(id: number, login: string, email: string): FakeProfile {
  return { id, login, emails: [{ email, primary: true, verified: true }] };
}

export interface FakeRepository {
  id: number;
  ownerId: number;
  name: string;
  description: string | null;
  language: string | null;
  homepage: string | null;
  fork: boolean;
  private: boolean;
  blocked: boolean;
  pushedAt: string;
  languages: Record<string, number>;
  tree: string[];
  archive: Buffer | null;
}

export function repository(
  id: number,
  ownerId: number,
  changes: Partial<FakeRepository> = {},
): FakeRepository {
  return {
    id,
    ownerId,
    name: `repo-${id}`,
    description: 'A game',
    language: 'TypeScript',
    homepage: null,
    fork: false,
    private: false,
    blocked: false,
    pushedAt: '2026-12-01T10:00:00Z',
    languages: { TypeScript: 100 },
    tree: [],
    archive: null,
    ...changes,
  };
}

export type FakeFailure =
  | 'rate_limit'
  | 'secondary_limit'
  | 'blocked'
  | 'forbidden'
  | 'timeout'
  | 'status'
  | 'network';

const json = (body: unknown, status = 200, headers?: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers });

const API = 'https://api.github.com';
const CODELOAD = 'https://codeload.github.com';
const NOT_FOUND = { message: 'Not Found' };
const REFUSALS = {
  secondary_limit: {
    message: 'You have exceeded a secondary rate limit. Please wait.',
  },
  blocked: { message: 'Repository access blocked', block: { reason: 'tos' } },
  forbidden: { message: 'Resource not accessible' },
};

export class FakeGithub {
  outage: 'status' | 'network' | null = null;
  apiOutage = false;
  repositoryFailure: { kind: FakeFailure; path?: string } | null = null;
  readonly tokens: string[] = [];
  readonly repositoryCalls: string[] = [];
  readonly downloads: { url: string; headers: unknown }[] = [];
  private readonly repositories = new Map<number, FakeRepository>();
  private readonly logins = new Map<number, string>();
  private readonly codes = new Map<
    string,
    { profile: FakeProfile; challenge: string }
  >();
  private readonly sessions = new Map<string, FakeProfile>();

  issueCode(account: FakeProfile, challenge: string): string {
    const code = randomUUID();
    this.logins.set(account.id, account.login);
    this.codes.set(code, { profile: account, challenge });
    return code;
  }

  addRepositories(...added: FakeRepository[]): void {
    for (const entry of added) {
      this.repositories.set(entry.id, entry);
    }
  }

  removeRepository(id: number): void {
    this.repositories.delete(id);
  }

  rename(accountId: number, login: string): void {
    this.logins.set(accountId, login);
  }

  readonly fetch = (url: string, init: RequestInit): Promise<Response> => {
    if (this.outage === 'network') {
      return Promise.reject(new TypeError('fetch failed'));
    }
    if (this.outage === 'status') {
      return Promise.resolve(json({}, 500));
    }
    if (url === 'https://github.com/login/oauth/access_token') {
      const body = JSON.parse(init.body as string) as Record<string, string>;
      return Promise.resolve(this.exchange(body));
    }
    if (url.startsWith(`${CODELOAD}/`)) {
      return Promise.resolve(this.download(url, init));
    }
    const { Authorization } = init.headers as Record<string, string>;
    return Authorization.startsWith('Basic ')
      ? this.asApplication(url, Authorization)
      : Promise.resolve(this.api(url, init));
  };

  private asApplication(url: string, authorization: string): Promise<Response> {
    const { pathname, searchParams } = new URL(url);
    this.repositoryCalls.push(pathname);
    const failure = this.repositoryFailure;
    if (failure && pathname.startsWith(failure.path ?? '')) {
      return this.fail(failure.kind);
    }
    const credentials = `${process.env.GITHUB_CLIENT_ID}:${process.env.GITHUB_CLIENT_SECRET}`;
    if (
      !url.startsWith(`${API}/`) ||
      authorization !== `Basic ${Buffer.from(credentials).toString('base64')}`
    ) {
      return Promise.resolve(json({ message: 'Bad credentials' }, 401));
    }
    return Promise.resolve(this.read(pathname, searchParams));
  }

  private fail(kind: FakeFailure): Promise<Response> {
    if (kind === 'network') {
      return Promise.reject(new TypeError('fetch failed'));
    }
    if (kind === 'timeout') {
      return Promise.reject(
        new DOMException('The operation timed out', 'TimeoutError'),
      );
    }
    if (kind in REFUSALS) {
      return Promise.resolve(
        json(REFUSALS[kind as keyof typeof REFUSALS], 403, {
          'x-ratelimit-remaining': '4200',
        }),
      );
    }
    return Promise.resolve(
      kind === 'status'
        ? json({ message: 'Server Error' }, 502)
        : json({ message: 'API rate limit exceeded' }, 403, {
            'x-ratelimit-remaining': '0',
            'retry-after': '0',
          }),
    );
  }

  private read(path: string, query: URLSearchParams): Response {
    const [, first, second, third] = path.split('/');
    if (first === 'user') {
      const login = this.logins.get(Number(second));
      return login === undefined
        ? json(NOT_FOUND, 404)
        : json({ id: Number(second), login });
    }
    if (first === 'users' && third === 'repos') {
      return this.page(second, query);
    }
    const found = first === 'repositories' && this.repositories.get(+second);
    if (!found) {
      return json(NOT_FOUND, 404);
    }
    if (found.blocked) {
      return json({ message: 'Repository access blocked' }, 451);
    }
    if (third === 'git') {
      return found.tree.length === 0
        ? json({ message: 'Git Repository is empty.' }, 409)
        : json({
            tree: found.tree.map((path) => ({ path, type: 'blob' })),
            truncated: false,
          });
    }
    return third === 'languages'
      ? json(found.languages)
      : json(this.toAnswer(found));
  }

  private download(url: string, init: RequestInit): Response {
    this.downloads.push({ url, headers: init.headers });
    const id = Number(/\/repository-(\d+)\/zip\/HEAD$/.exec(url)?.[1]);
    const archive = this.repositories.get(id)?.archive;
    return archive
      ? new Response(new Uint8Array(archive))
      : new Response(null, { status: 404 });
  }

  private page(login: string, query: URLSearchParams): Response {
    const owned = [...this.repositories.values()]
      .filter(({ ownerId }) => this.logins.get(ownerId) === login)
      .sort((a, b) => b.pushedAt.localeCompare(a.pushedAt));
    const size = Number(query.get('per_page'));
    const end = Number(query.get('page')) * size;
    return json(
      owned.slice(end - size, end).map((entry) => this.toAnswer(entry)),
      200,
      owned.length > end ? { link: `<${API}/next>; rel="next"` } : undefined,
    );
  }

  private toAnswer(entry: FakeRepository) {
    const login = this.logins.get(entry.ownerId);
    return {
      id: entry.id,
      name: entry.name,
      description: entry.description,
      language: entry.language,
      homepage: entry.homepage,
      fork: entry.fork,
      private: entry.private,
      pushed_at: entry.pushedAt,
      html_url: `https://github.com/${login}/repository-${entry.id}`,
      owner: { id: entry.ownerId, login },
    };
  }

  private exchange(body: Record<string, string>): Response {
    const issued = this.codes.get(body.code);
    const challenge = createHash('sha256')
      .update(body.code_verifier)
      .digest('base64url');
    if (
      !issued ||
      issued.challenge !== challenge ||
      body.client_id !== process.env.GITHUB_CLIENT_ID ||
      body.client_secret !== process.env.GITHUB_CLIENT_SECRET
    ) {
      return json({ error: 'bad_verification_code' });
    }
    this.codes.delete(body.code);
    const token = `gho_${randomUUID()}`;
    this.tokens.push(token);
    this.sessions.set(`Bearer ${token}`, issued.profile);
    return json({ access_token: token, token_type: 'bearer' });
  }

  private api(url: string, init: RequestInit): Response {
    const headers = init.headers as Record<string, string>;
    const account = this.sessions.get(headers.Authorization);
    if (this.apiOutage) {
      return json({ message: 'Server Error' }, 500);
    }
    if (!account) {
      return json({ message: 'Bad credentials' }, 401);
    }
    if (url === 'https://api.github.com/user') {
      return json({ id: account.id, login: account.login });
    }
    return url === 'https://api.github.com/user/emails?per_page=100'
      ? json(account.emails)
      : json({ message: 'Not Found' }, 404);
  }
}
