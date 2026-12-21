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

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

export class FakeGithub {
  outage: 'status' | 'network' | null = null;
  apiOutage = false;
  readonly tokens: string[] = [];
  private readonly codes = new Map<
    string,
    { profile: FakeProfile; challenge: string }
  >();
  private readonly sessions = new Map<string, FakeProfile>();

  issueCode(account: FakeProfile, challenge: string): string {
    const code = randomUUID();
    this.codes.set(code, { profile: account, challenge });
    return code;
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
    return Promise.resolve(this.api(url, init));
  };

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
