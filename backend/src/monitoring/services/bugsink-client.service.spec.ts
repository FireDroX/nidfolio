import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { BugsinkEvent } from '../error-event.js';
import {
  BugsinkClientService,
  SEND_TIMEOUT_MS,
} from './bugsink-client.service.js';

const DSN = 'http://secretkey@bugsink.test:8000/1';
const ENDPOINT = 'http://bugsink.test:8000/api/1/envelope/';
const EVENT = {
  event_id: 'a'.repeat(32),
  release: '1.2.3',
  logentry: { formatted: 'Report #1: illégal' },
} as BugsinkEvent;

describe('BugsinkClientService', () => {
  const fetchMock = vi.fn<typeof fetch>();
  let warnings: unknown[][];

  function start(dsn?: string): BugsinkClientService {
    const client = new BugsinkClientService({
      get: () => dsn,
    } as unknown as ConfigService);
    client.onModuleInit();
    return client;
  }

  beforeEach(() => {
    warnings = [];
    vi.spyOn(Logger.prototype, 'warn').mockImplementation((...args) => {
      warnings.push(args);
    });
    fetchMock
      .mockReset()
      .mockImplementation(() => Promise.resolve(new Response('{}')));
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('posts a Sentry envelope with the key in a header', async () => {
    const client = start(`  ${DSN}  `);
    expect(client.enabled).toBe(true);
    await client.send(EVENT);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(ENDPOINT);
    expect(init).toMatchObject({
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth':
          'Sentry sentry_version=7, sentry_key=secretkey, sentry_client=server/1.2.3',
      },
    });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    const [header, item, payload] = (init?.body as string).split('\n');
    expect(JSON.parse(header)).toEqual({
      event_id: EVENT.event_id,
      sent_at: expect.any(String) as string,
    });
    expect(JSON.parse(item)).toEqual({
      type: 'event',
      length: Buffer.byteLength(payload),
      content_type: 'application/json',
    });
    expect(JSON.parse(payload)).toEqual(EVENT);
  });

  it.each([undefined, '', '   '])(
    'is off and silent with the DSN %j',
    async (dsn) => {
      const client = start(dsn);
      expect(client.enabled).toBe(false);
      await client.send(EVENT);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(warnings).toEqual([]);
    },
  );

  it('is off with a malformed DSN, without repeating it', async () => {
    const client = start('http://secret-key@bugsink.test/x');
    expect(client.enabled).toBe(false);
    await client.send(EVENT);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(warnings).toEqual([
      ['BUGSINK_DSN is not a valid DSN: error tracking is off'],
    ]);
  });

  it.each([
    [
      'ECONNREFUSED',
      () =>
        Promise.reject(
          new TypeError(`fetch failed ${DSN}`, {
            cause: Object.assign(new Error(DSN), { code: 'ECONNREFUSED' }),
          }),
        ),
    ],
    ['TypeError', () => Promise.reject(new TypeError(DSN))],
    [
      'TimeoutError',
      () => Promise.reject(new DOMException(DSN, 'TimeoutError')),
    ],
    ['status 503', () => Promise.resolve(new Response('no', { status: 503 }))],
  ])(
    'warns once with %s until a success, without the DSN',
    async (reason, failure) => {
      const client = start(DSN);
      fetchMock.mockImplementation(failure);
      await expect(client.send(EVENT)).resolves.toBeUndefined();
      await client.send(EVENT);
      expect(warnings).toEqual([[`Error tracking unavailable: ${reason}`]]);
      fetchMock.mockImplementationOnce(() => Promise.resolve(new Response()));
      await client.send(EVENT);
      await client.send(EVENT);
      expect(warnings).toHaveLength(2);
    },
  );

  it('gives up after the time limit', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    await start(DSN).send(EVENT);
    expect(timeout).toHaveBeenCalledExactlyOnceWith(SEND_TIMEOUT_MS);
  });

  it('waits for the pending sends, but not for long', async () => {
    const client = start(DSN);
    const answer = Promise.withResolvers<Response>();
    fetchMock.mockReturnValue(answer.promise);
    void client.send(EVENT);
    let flushed = false;
    const flushing = client.flush(60_000).then(() => {
      flushed = true;
    });
    await new Promise((resolve) => setImmediate(resolve));
    expect(flushed).toBe(false);
    answer.resolve(new Response());
    await flushing;

    vi.useFakeTimers();
    fetchMock.mockReturnValue(new Promise(() => undefined));
    void client.send(EVENT);
    const given = client.flush(2000);
    await vi.advanceTimersByTimeAsync(2000);
    await expect(given).resolves.toBeUndefined();
  });
});
