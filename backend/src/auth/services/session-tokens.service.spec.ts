import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { SessionTokensService } from './session-tokens.service.js';

const ACCESS_SECRET = 'access-secret-used-by-the-tests-only';
const REFRESH_SECRET = 'refresh-secret-used-by-the-tests-only';

describe('SessionTokensService', () => {
  const jwt = new JwtService();
  const tokens = new SessionTokensService(
    jwt,
    new ConfigService({
      JWT_ACCESS_SECRET: ACCESS_SECRET,
      JWT_REFRESH_SECRET: REFRESH_SECRET,
    }),
  );
  const pending = {
    state: 'state',
    codeVerifier: 'verifier',
    redirectUrl: 'http://localhost:5173/',
  };
  const forge = (
    payload: object,
    secret = ACCESS_SECRET,
    algorithm = 'HS256',
  ) =>
    jwt.signAsync(payload, {
      secret,
      algorithm: algorithm as 'HS256',
      expiresIn: 60,
    });

  afterEach(() => vi.useRealTimers());

  it('reads back its own session tokens, with nothing but the account id', async () => {
    const token = await tokens.signSession('access', 42);
    expect(await tokens.readSession('access', token)).toBe(42);
    expect(Object.keys(jwt.decode<object>(token)).sort()).toEqual([
      'exp',
      'iat',
      'sub',
      'type',
    ]);
  });

  it.each([
    ['access', 15 * 60],
    ['refresh', 7 * 24 * 60 * 60],
  ] as const)('expires the %s token', async (type, lifetime) => {
    vi.useFakeTimers();
    const token = await tokens.signSession(type, 42);
    vi.advanceTimersByTime((lifetime - 1) * 1000);
    expect(await tokens.readSession(type, token)).toBe(42);
    vi.advanceTimersByTime(1000);
    expect(await tokens.readSession(type, token)).toBeNull();
  });

  it('refuses a missing, tampered or foreign token', async () => {
    const token = await tokens.signSession('access', 42);
    const [header, , signature] = token.split('.');
    const payload = Buffer.from('{"sub":"1","type":"access"}').toString(
      'base64url',
    );
    const unsigned = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${payload}.`;
    for (const value of [
      undefined,
      '',
      'not-a-token',
      `${header}.${payload}.${signature}`,
      unsigned,
      await forge({ sub: '42', type: 'access' }, 'z'.repeat(32)),
    ]) {
      expect(await tokens.readSession('access', value)).toBeNull();
    }
  });

  it('refuses another algorithm, even with the right secret', async () => {
    const token = await forge(
      { sub: '42', type: 'access' },
      ACCESS_SECRET,
      'HS512',
    );
    expect(await tokens.readSession('access', token)).toBeNull();
  });

  it('refuses a token of another type', async () => {
    const refresh = await tokens.signSession('refresh', 42);
    const state = await tokens.signPendingSignIn(pending);
    for (const token of [
      refresh,
      state,
      await forge({ sub: '42', type: 'refresh' }),
      await forge({ sub: '42' }),
    ]) {
      expect(await tokens.readSession('access', token)).toBeNull();
    }
    const access = await tokens.signSession('access', 42);
    expect(await tokens.readSession('refresh', access)).toBeNull();
    expect(await tokens.readPendingSignIn(access)).toBeNull();
  });

  it.each(['0', '-1', '1.5', '1e3', 'abc', undefined])(
    'refuses %j as an account id',
    async (sub) => {
      const token = await forge({ sub, type: 'access' });
      expect(await tokens.readSession('access', token)).toBeNull();
    },
  );

  it('reads back a pending sign-in with its expiry', async () => {
    vi.useFakeTimers({ now: new Date('2026-01-01T00:00:00Z') });
    const token = await tokens.signPendingSignIn(pending);
    expect(await tokens.readPendingSignIn(token)).toEqual({
      ...pending,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });
  });
});
