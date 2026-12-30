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
    LEGAL_PUBLISHER: 'Camille Exemple',
    LEGAL_CONTACT_EMAIL: 'contact@example.org',
    LEGAL_HOST: 'Exemple Hébergement, Paris, France',
    TURNSTILE_SITE_KEY: '0x4AAAAAAAexampleSiteKey',
    TURNSTILE_SECRET_KEY: '0x4AAAAAAAexampleSecretKey',
  };
}

const WORKERS_AI = {
  CLOUDFLARE_ACCOUNT_ID: '0123456789ABCDEF0123456789abcdef',
  CLOUDFLARE_AI_TOKEN: 'workers-ai-token-from-a-vault',
  CLOUDFLARE_AI_MODEL: '@cf/google/gemma-4-26b-a4b-it',
};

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

  it.each(['LEGAL_PUBLISHER', 'LEGAL_CONTACT_EMAIL', 'LEGAL_HOST'])(
    'requires %s in production only',
    (key) => {
      for (const value of [undefined, '  ']) {
        expect(problemsFor({ [key]: value, NODE_ENV: 'production' })).toEqual([
          `${key}: is required`,
        ]);
        for (const NODE_ENV of [undefined, 'development', 'test']) {
          expect(problemsFor({ [key]: value, NODE_ENV })).toEqual([]);
        }
      }
    },
  );

  it('accepts Workers AI left out in every environment, or set in full', () => {
    const blank = {
      CLOUDFLARE_ACCOUNT_ID: '  ',
      CLOUDFLARE_AI_TOKEN: '',
      CLOUDFLARE_AI_MODEL: undefined,
    };
    for (const NODE_ENV of [undefined, 'development', 'test', 'production']) {
      expect(problemsFor({ ...blank, NODE_ENV })).toEqual([]);
      expect(problemsFor({ ...WORKERS_AI, NODE_ENV })).toEqual([]);
    }
  });

  it.each(Object.keys(WORKERS_AI))(
    'requires %s once another Workers AI variable is set',
    (key) => {
      for (const value of [undefined, '  ']) {
        expect(problemsFor({ ...WORKERS_AI, [key]: value })).toEqual([
          `${key}: is required`,
        ]);
      }
      const others = Object.keys(WORKERS_AI).filter((other) => other !== key);
      expect(
        problemsFor({ [key]: WORKERS_AI[key as keyof typeof WORKERS_AI] }),
      ).toEqual(others.map((other) => `${other}: is required`));
    },
  );

  it.each([
    ['CLOUDFLARE_ACCOUNT_ID', 'abc123'],
    ['CLOUDFLARE_ACCOUNT_ID', 'g'.repeat(32)],
    ['CLOUDFLARE_ACCOUNT_ID', `${'a'.repeat(32)}/x`],
    ['CLOUDFLARE_AI_MODEL', 'gemma'],
    ['CLOUDFLARE_AI_MODEL', '@cf/google'],
    ['CLOUDFLARE_AI_MODEL', '@cf/google/..'],
    ['CLOUDFLARE_AI_MODEL', '@cf/../model'],
    ['CLOUDFLARE_AI_MODEL', '@cf/google/model/more'],
    ['CLOUDFLARE_AI_MODEL', '@cf/google/model?x=1'],
    ['CLOUDFLARE_AI_MODEL', '@other/google/model'],
  ])('refuses %s set to %s without repeating it', (key, value) => {
    const problems = problemsFor({ ...WORKERS_AI, [key]: value });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(new RegExp(`^${key}: must be `));
    expect(problems[0]).not.toContain(value);
  });

  it('refuses a well-known default value as the Workers AI token', () => {
    expect(
      problemsFor({ ...WORKERS_AI, CLOUDFLARE_AI_TOKEN: 'changeme' }),
    ).toEqual(['CLOUDFLARE_AI_TOKEN: uses a well-known default value']);
  });

  it.each(['TURNSTILE_SITE_KEY', 'TURNSTILE_SECRET_KEY'])(
    'requires %s in production, and outside it once the other is set',
    (key) => {
      for (const value of [undefined, '  ']) {
        for (const NODE_ENV of [undefined, 'development', 'production']) {
          expect(problemsFor({ [key]: value, NODE_ENV })).toEqual([
            `${key}: is required`,
          ]);
        }
      }
    },
  );

  it('accepts no Turnstile key at all outside production only', () => {
    const none = {
      TURNSTILE_SITE_KEY: '',
      TURNSTILE_SECRET_KEY: undefined,
    };
    for (const NODE_ENV of [undefined, 'development', 'test']) {
      expect(problemsFor({ ...none, NODE_ENV })).toEqual([]);
    }
    expect(problemsFor({ ...none, NODE_ENV: 'production' })).toEqual([
      'TURNSTILE_SITE_KEY: is required',
      'TURNSTILE_SECRET_KEY: is required',
    ]);
  });

  it.each([
    ['TURNSTILE_SITE_KEY', '1x00000000000000000000AA'],
    ['TURNSTILE_SITE_KEY', '2x00000000000000000000AB'],
    ['TURNSTILE_SITE_KEY', '1x00000000000000000000BB'],
    ['TURNSTILE_SITE_KEY', '3x00000000000000000000FF'],
    ['TURNSTILE_SECRET_KEY', '1x0000000000000000000000000000000AA'],
    ['TURNSTILE_SECRET_KEY', '2x0000000000000000000000000000000AA'],
    ['TURNSTILE_SECRET_KEY', ' 3x0000000000000000000000000000000AA '],
  ])(
    'refuses in production only the test %s %s, without printing it',
    (key, value) => {
      expect(problemsFor({ [key]: value, NODE_ENV: 'production' })).toEqual([
        `${key}: is a Turnstile test key`,
      ]);
      expect(problemsFor({ [key]: value, NODE_ENV: 'development' })).toEqual(
        [],
      );
    },
  );

  it.each([undefined, '', 'Exemple Réseau'])(
    'accepts %j as the network provider',
    (value) => {
      for (const NODE_ENV of ['development', 'production']) {
        expect(
          problemsFor({ LEGAL_NETWORK_PROVIDER: value, NODE_ENV }),
        ).toEqual([]);
      }
    },
  );

  it.each([
    'contact',
    'contact@example',
    'contact@example.org?subject=x',
    'Camille <contact@example.org>',
    `${'a'.repeat(243)}@example.org`,
  ])('refuses %s as the contact address without printing it', (value) => {
    for (const NODE_ENV of ['development', 'production']) {
      expect(problemsFor({ LEGAL_CONTACT_EMAIL: value, NODE_ENV })).toEqual([
        'LEGAL_CONTACT_EMAIL: must be an e-mail address',
      ]);
    }
  });

  it('accepts a contact address of 254 characters', () => {
    const value = `${'a'.repeat(242)}@example.org`;
    expect(problemsFor({ LEGAL_CONTACT_EMAIL: value })).toEqual([]);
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

  it.each([undefined, '', '  ', 'open', 'closed', ' closed '])(
    'accepts %j as the registration state',
    (value) => {
      expect(problemsFor({ REGISTRATION: value })).toEqual([]);
    },
  );

  it.each(['Closed', 'OPEN', 'true', 'false', '0', 'open,closed'])(
    'refuses %s as the registration state without printing it',
    (value) => {
      expect(problemsFor({ REGISTRATION: value })).toEqual([
        'REGISTRATION: must be open or closed',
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

  it.each([
    [{ APP_ORIGIN: 'https://example.org' }],
    [{ APP_ORIGIN: 'https://example-projects.net' }],
  ])('refuses the application on the host of %j', (origins) => {
    for (const NODE_ENV of ['development', 'production']) {
      expect(problemsFor({ ...origins, NODE_ENV })).toEqual([
        'APP_ORIGIN: host must differ from those of SITE_ORIGIN and PROJECTS_ORIGIN',
      ]);
    }
  });

  it.each([
    'https://example.org',
    'https://example.org:8443',
    'https://projects.example.org',
    'https://example-projects.net',
  ])('accepts playable projects on %s in every environment', (value) => {
    for (const NODE_ENV of ['development', 'production']) {
      expect(problemsFor({ PROJECTS_ORIGIN: value, NODE_ENV })).toEqual([]);
    }
  });

  it('refuses playable projects under the application in production only', () => {
    const PROJECTS_ORIGIN = 'https://projects.app.example.org';
    expect(problemsFor({ PROJECTS_ORIGIN })).toEqual([]);
    expect(problemsFor({ PROJECTS_ORIGIN, NODE_ENV: 'production' })).toEqual([
      'PROJECTS_ORIGIN: must not be a subdomain of APP_ORIGIN in production',
    ]);
  });

  it.each([
    { APP_ORIGIN: 'https://abcdefgh12345678.example.org' },
    { SITE_ORIGIN: 'https://abcdefgh12345678.example.org' },
  ])('refuses %j, which reads as a playable project', (origins) => {
    for (const NODE_ENV of ['development', 'production']) {
      expect(
        problemsFor({
          ...origins,
          PROJECTS_ORIGIN: 'https://example.org:8443',
          SITE_ORIGIN: 'https://www.example.org',
          ...origins,
          NODE_ENV,
        }),
      ).toEqual([
        'APP_ORIGIN, SITE_ORIGIN: hosts must not look like a playable project host',
      ]);
    }
  });

  it('accepts a host that only resembles a playable project', () => {
    expect(
      problemsFor({
        APP_ORIGIN: 'https://abcdefgh1234567.example.org',
        SITE_ORIGIN: 'https://a.abcdefgh12345678.example.org',
        PROJECTS_ORIGIN: 'https://example.org',
        NODE_ENV: 'production',
      }),
    ).toEqual([]);
  });
});
