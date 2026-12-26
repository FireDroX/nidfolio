import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { ChallengeFailedException } from '../../common/exceptions/reports/challenge-failed.exception.js';
import { ChallengeUnavailableException } from '../../common/exceptions/reports/challenge-unavailable.exception.js';
import {
  TURNSTILE_TEST_SECRET_KEY,
  TURNSTILE_TEST_SITE_KEY,
  TURNSTILE_VERIFY_URL,
  TurnstileService,
} from './turnstile.service.js';

const SECRET = 'secret-from-a-vault';
const TOKEN = 'token-of-a-visitor';

function toService(values: Record<string, string> = {}): TurnstileService {
  return new TurnstileService({
    get: (key: string) => values[key],
  } as unknown as ConfigService);
}

const answer = (body: unknown, status = 200) =>
  Promise.resolve(
    new Response(typeof body === 'string' ? body : JSON.stringify(body), {
      status,
    }),
  );

const refusal = (...codes: unknown[]) => ({
  success: false,
  'error-codes': codes,
});

describe('TurnstileService', () => {
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
  const logged = vi.fn();
  const service = toService({
    TURNSTILE_SITE_KEY: ' site-key ',
    TURNSTILE_SECRET_KEY: ` ${SECRET} `,
  });

  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('fetch', fetch);
    for (const level of ['log', 'warn', 'error'] as const) {
      vi.spyOn(Logger.prototype, level).mockImplementation(logged);
    }
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function sent(): Record<string, string> {
    return Object.fromEntries(fetch.mock.calls[0][1].body as URLSearchParams);
  }

  it('gives the configured keys, or the test keys without them', async () => {
    fetch.mockImplementation(() => answer({ success: true }));
    expect(service.siteKey).toBe('site-key');
    const none: Record<string, string>[] = [{}, { TURNSTILE_SITE_KEY: '  ' }];
    for (const empty of none) {
      expect(toService(empty).siteKey).toBe(TURNSTILE_TEST_SITE_KEY);
    }
    await toService().verify(TOKEN);
    expect(sent().secret).toBe(TURNSTILE_TEST_SECRET_KEY);
  });

  it('accepts a verified token, sending only the secret and the token', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    fetch.mockImplementation(() => answer({ success: true }));
    await expect(service.verify(TOKEN)).resolves.toBeUndefined();
    expect(timeout).toHaveBeenCalledWith(10_000);
    const [[url, init]] = fetch.mock.calls;
    expect(url).toBe(TURNSTILE_VERIFY_URL);
    expect(init.method).toBe('POST');
    expect(init.signal).toBe(timeout.mock.results[0].value);
    expect(init.body).toBeInstanceOf(URLSearchParams);
    expect(sent()).toEqual({ secret: SECRET, response: TOKEN });
    expect(logged).not.toHaveBeenCalled();
  });

  it.each([undefined, ''])(
    'refuses the token %j without asking',
    async (token) => {
      await expect(service.verify(token)).rejects.toThrow(
        ChallengeFailedException,
      );
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['missing-input-response'],
    ['invalid-input-response'],
    ['timeout-or-duplicate'],
    ['invalid-input-response', 'timeout-or-duplicate'],
  ])('refuses a token answered with %s', async (...codes) => {
    fetch.mockImplementation(() => answer(refusal(...codes)));
    await expect(service.verify(TOKEN)).rejects.toThrow(
      ChallengeFailedException,
    );
    expect(logged).not.toHaveBeenCalled();
  });

  it.each([
    [
      'a network failure',
      () => Promise.reject(new TypeError(`fetch failed ${SECRET}`)),
      'TypeError',
    ],
    [
      'a timeout',
      () => Promise.reject(new DOMException(TOKEN, 'TimeoutError')),
      'TimeoutError',
    ],
    ['a server error', () => answer(refusal(), 500), 'status 500'],
    [
      'a refusal with another status',
      () => answer(refusal('invalid-input-response'), 400),
      'status 400',
    ],
    ['a success with another status', () => answer({ success: true }, 503)],
    ['a body that is not JSON', () => answer('<html>'), 'SyntaxError'],
    ['an empty body', () => answer('null'), 'no error code'],
    ['a body without verdict', () => answer({}), 'no error code'],
    ['a success as text', () => answer({ success: 'true' }), 'no error code'],
    ['no error code', () => answer(refusal()), 'no error code'],
    [
      'codes that are not a list',
      () => answer({ success: false, 'error-codes': 'timeout-or-duplicate' }),
      'no error code',
    ],
    [
      'an internal error',
      () => answer(refusal('internal-error')),
      'internal-error',
    ],
    [
      'a wrong secret',
      () => answer(refusal('invalid-input-secret')),
      'invalid-input-secret',
    ],
    [
      'a missing secret',
      () => answer(refusal('missing-input-secret')),
      'missing-input-secret',
    ],
    ['a bad request', () => answer(refusal('bad-request')), 'bad-request'],
    ['an unknown code', () => answer(refusal('new-code')), 'new-code'],
    [
      'a refusal mixed with another code',
      () => answer(refusal('timeout-or-duplicate', 'internal-error')),
      'timeout-or-duplicate, internal-error',
    ],
    [
      'codes carrying data',
      () => answer(refusal(`bad ${TOKEN}`, SECRET.toUpperCase(), 7)),
      'no error code',
    ],
  ])('fails closed on %s', async (_, reply, reason?: string) => {
    fetch.mockImplementation(reply);
    await expect(service.verify(TOKEN)).rejects.toThrow(
      ChallengeUnavailableException,
    );
    expect(logged).toHaveBeenCalledOnce();
    const [[line]] = logged.mock.calls as [string][];
    expect(line).toMatch(/^Turnstile verification unavailable: /);
    if (reason !== undefined) {
      expect(line).toBe(`Turnstile verification unavailable: ${reason}`);
    }
    expect(line).not.toContain(TOKEN);
    expect(line).not.toContain(SECRET);
  });
});
