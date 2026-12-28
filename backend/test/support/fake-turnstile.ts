import { randomUUID } from 'node:crypto';

export class FakeTurnstile {
  outage: 'status' | 'network' | null = null;
  readonly requests: Record<string, string>[] = [];
  private readonly issued = new Set<string>();
  private readonly spent = new Set<string>();

  issue(): string {
    const token = `turnstile-${randomUUID()}`;
    this.issued.add(token);
    return token;
  }

  readonly fetch = (init: RequestInit): Promise<Response> => {
    const request = Object.fromEntries(init.body as URLSearchParams);
    this.requests.push(request);
    if (this.outage === 'network') {
      return Promise.reject(new TypeError('fetch failed'));
    }
    if (this.outage === 'status') {
      return Promise.resolve(Response.json({}, { status: 502 }));
    }
    const { secret, response } = request;
    const code =
      secret !== process.env.TURNSTILE_SECRET_KEY
        ? 'invalid-input-secret'
        : !this.issued.has(response)
          ? 'invalid-input-response'
          : this.spent.has(response)
            ? 'timeout-or-duplicate'
            : null;
    this.spent.add(response);
    return Promise.resolve(
      Response.json(
        code === null
          ? { success: true, 'error-codes': [] }
          : { success: false, 'error-codes': [code] },
      ),
    );
  };
}
