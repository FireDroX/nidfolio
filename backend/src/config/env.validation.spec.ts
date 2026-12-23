import { InvalidEnvironmentException } from '../common/exceptions/config/invalid-environment.exception.js';
import { validateEnvironment } from './env.validation.js';

function validConfig(): Record<string, unknown> {
  return {
    APP_NAME: 'Example',
    APP_ORIGIN: 'https://app.example.org',
    SITE_ORIGIN: 'https://example.org',
    PROJECTS_ORIGIN: 'https://example-projects.net',
    DB_HOST: 'database',
    DB_USERNAME: 'portfolios',
    DB_DATABASE: 'portfolios',
    DB_PASSWORD: 'db-password-from-a-vault',
    MINIO_ENDPOINT: 'storage',
    MINIO_ACCESS_KEY: 'portfolios',
    MINIO_BUCKET: 'portfolios',
    MINIO_SECRET_KEY: 'storage-secret-from-a-vault',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
    GITHUB_CLIENT_ID: 'client-id-from-github',
    GITHUB_CLIENT_SECRET: 'client-secret-from-github',
  };
}

function problemsFor(changes: Record<string, unknown>): string[] {
  try {
    validateEnvironment({ ...validConfig(), ...changes });
  } catch (error) {
    if (error instanceof InvalidEnvironmentException) {
      return error.problems;
    }
    throw error;
  }
  return [];
}

describe('validateEnvironment', () => {
  it('accepts a complete configuration', () => {
    expect(problemsFor({ NODE_ENV: 'production' })).toEqual([]);
  });

  it.each([
    'APP_NAME',
    'APP_ORIGIN',
    'SITE_ORIGIN',
    'PROJECTS_ORIGIN',
    'DB_HOST',
    'DB_USERNAME',
    'DB_DATABASE',
    'DB_PASSWORD',
    'MINIO_ENDPOINT',
    'MINIO_ACCESS_KEY',
    'MINIO_BUCKET',
    'MINIO_SECRET_KEY',
    'JWT_ACCESS_SECRET',
    'JWT_REFRESH_SECRET',
    'GITHUB_CLIENT_ID',
    'GITHUB_CLIENT_SECRET',
  ])('requires %s', (key) => {
    expect(problemsFor({ [key]: '  ' })).toEqual([`${key}: is required`]);
  });

  it.each([undefined, '', '  ', 'firedrox'])(
    'accepts %j as the example portfolio',
    (value) => {
      expect(problemsFor({ EXAMPLE_PORTFOLIO: value })).toEqual([]);
    },
  );

  it.each(['FireDroX', 'ab', '-demo', 'admin', 'a/b'])(
    'refuses %s as the example portfolio',
    (value) => {
      expect(problemsFor({ EXAMPLE_PORTFOLIO: value })).toEqual([
        'EXAMPLE_PORTFOLIO: must be a valid username',
      ]);
    },
  );

  it.each(['PORT', 'DB_PORT', 'MINIO_PORT'])(
    'accepts an absent or valid %s',
    (key) => {
      for (const value of [undefined, '', '1', '3000', '65535']) {
        expect(problemsFor({ [key]: value })).toEqual([]);
      }
    },
  );

  it.each(['PORT', 'DB_PORT', 'MINIO_PORT'])(
    'refuses an invalid %s without printing it',
    (key) => {
      for (const value of ['0', '65536', '-1', '80.5', 'http', '0x50']) {
        expect(problemsFor({ [key]: value })).toEqual([
          `${key}: must be an integer from 1 to 65535`,
        ]);
      }
    },
  );

  it('refuses a well-known secret', () => {
    expect(problemsFor({ DB_PASSWORD: 'root' })).toEqual([
      'DB_PASSWORD: uses a well-known default value',
    ]);
  });

  it.each([
    ['JWT_ACCESS_SECRET', 'ci-jwt-access-secret-not-for-production'],
    ['JWT_REFRESH_SECRET', 'ci-jwt-refresh-secret-not-for-production'],
    ['GITHUB_CLIENT_ID', 'your-client-id'],
    ['GITHUB_CLIENT_SECRET', 'Your-Client-Secret'],
  ])('refuses a well-known %s', (key, value) => {
    expect(problemsFor({ [key]: value })).toEqual([
      `${key}: uses a well-known default value`,
    ]);
  });

  it.each(['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'])(
    'refuses a short %s without printing it',
    (key) => {
      expect(problemsFor({ [key]: 'c'.repeat(31) })).toEqual([
        `${key}: must be at least 32 characters long`,
      ]);
    },
  );

  it('refuses the same secret for both session tokens', () => {
    expect(problemsFor({ JWT_REFRESH_SECRET: 'a'.repeat(32) })).toEqual([
      'JWT_ACCESS_SECRET, JWT_REFRESH_SECRET: must differ',
    ]);
  });

  it.each(['0', '1', '10', ''])('accepts %j proxy hops', (value) => {
    expect(problemsFor({ TRUST_PROXY_HOPS: value })).toEqual([]);
  });

  it.each(['-1', '11', '1.5', 'true', 'loopback'])(
    'refuses %s proxy hops',
    (value) => {
      expect(problemsFor({ TRUST_PROXY_HOPS: value })).toEqual([
        'TRUST_PROXY_HOPS: must be an integer from 0 to 10',
      ]);
    },
  );

  it.each(['example.org', 'https://example.org/', 'ftp://example.org'])(
    'refuses %s as an origin',
    (value) => {
      expect(problemsFor({ SITE_ORIGIN: value })).toHaveLength(1);
    },
  );

  it('refuses two origins on the same host', () => {
    expect(problemsFor({ APP_ORIGIN: 'https://example.org' })).toHaveLength(1);
  });

  it('refuses playable projects under the site domain in production only', () => {
    const PROJECTS_ORIGIN = 'https://projects.example.org';
    expect(problemsFor({ PROJECTS_ORIGIN })).toEqual([]);
    expect(
      problemsFor({ PROJECTS_ORIGIN, NODE_ENV: 'production' }),
    ).toHaveLength(1);
  });
});
