import type { BugsinkEvent } from '../../src/monitoring/error-event.js';

export const FAKE_BUGSINK_DSN = 'http://fakekey@bugsink.test:8000/1';
export const FAKE_BUGSINK_URL = 'http://bugsink.test:8000/api/1/envelope/';

export class FakeBugsink {
  outage: 'status' | 'network' | 'silent' | null = null;
  readonly requests: { body: string; headers: Record<string, string> }[] = [];

  get events(): BugsinkEvent[] {
    return this.requests.map(
      ({ body }) => JSON.parse(body.split('\n')[2]) as BugsinkEvent,
    );
  }

  readonly fetch = (init: RequestInit): Promise<Response> => {
    this.requests.push({
      body: init.body as string,
      headers: init.headers as Record<string, string>,
    });
    if (this.outage === 'network') {
      return Promise.reject(new TypeError('fetch failed'));
    }
    if (this.outage === 'silent') {
      return new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () =>
          reject(init.signal?.reason as Error),
        );
      });
    }
    const status = this.outage === 'status' ? 500 : 200;
    return Promise.resolve(Response.json({}, { status }));
  };
}
