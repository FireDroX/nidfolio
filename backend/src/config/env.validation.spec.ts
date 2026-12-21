import { InvalidEnvironmentException } from '../common/exceptions/config/invalid-environment.exception.js';
import { validateEnvironment } from './env.validation.js';

function validConfig(): Record<string, unknown> {
  return {
    APP_NAME: 'Example',
    APP_ORIGIN: 'https://app.example.org',
    SITE_ORIGIN: 'https://example.org',
    PROJECTS_ORIGIN: 'https://example-projects.net',
    DB_PASSWORD: 'db-password-from-a-vault',
    MINIO_SECRET_KEY: 'storage-secret-from-a-vault',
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
    'DB_PASSWORD',
    'MINIO_SECRET_KEY',
  ])('requires %s', (key) => {
    expect(problemsFor({ [key]: '  ' })).toEqual([`${key}: is required`]);
  });

  it('refuses a well-known secret', () => {
    expect(problemsFor({ DB_PASSWORD: 'root' })).toEqual([
      'DB_PASSWORD: uses a well-known default value',
    ]);
  });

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
