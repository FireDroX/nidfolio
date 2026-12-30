import { InvalidEnvironmentException } from '../common/exceptions/config/invalid-environment.exception.js';
import {
  CLOUDFLARE_ACCOUNT_ID_PATTERN,
  CLOUDFLARE_AI_KEYS,
  CLOUDFLARE_AI_MODEL_PATTERN,
  CONTACT_EMAIL_PATTERN,
  KNOWN_DEFAULT_SECRETS,
  PUBLIC_ID_PATTERN,
  TURNSTILE_TEST_KEY_PATTERN,
} from '../common/variables.global.js';
import { findUsernameProblem } from '../portfolios/username-rules.js';

type RawEnvironment = Record<string, unknown>;

const MIN_SIGNING_SECRET_LENGTH = 32;

const ORIGIN_KEYS = ['APP_ORIGIN', 'SITE_ORIGIN', 'PROJECTS_ORIGIN'] as const;

const CONNECTION_KEYS = [
  'DB_HOST',
  'DB_USERNAME',
  'DB_DATABASE',
  'MINIO_ENDPOINT',
  'MINIO_ACCESS_KEY',
  'MINIO_BUCKET',
] as const;

const PORT_KEYS = ['PORT', 'DB_PORT', 'MINIO_PORT'] as const;

const LEGAL_KEYS = [
  'LEGAL_PUBLISHER',
  'LEGAL_CONTACT_EMAIL',
  'LEGAL_HOST',
] as const;

const TURNSTILE_KEYS = ['TURNSTILE_SITE_KEY', 'TURNSTILE_SECRET_KEY'] as const;

const MAX_EMAIL_LENGTH = 254;

function readValue(config: RawEnvironment, key: string): string | undefined {
  const value = config[key];
  return typeof value === 'string' && value.trim() !== ''
    ? value.trim()
    : undefined;
}

function requiredValue(config: RawEnvironment, key: string): string[] {
  return readValue(config, key) === undefined ? [`${key}: is required`] : [];
}

function requiredSecret(config: RawEnvironment, key: string): string[] {
  const value = readValue(config, key);
  if (value === undefined) {
    return [`${key}: is required`];
  }
  return KNOWN_DEFAULT_SECRETS.includes(value.toLowerCase())
    ? [`${key}: uses a well-known default value`]
    : [];
}

function signingSecretProblems(config: RawEnvironment, key: string): string[] {
  const problems = requiredSecret(config, key);
  const value = readValue(config, key);
  return problems.length === 0 && value!.length < MIN_SIGNING_SECRET_LENGTH
    ? [`${key}: must be at least ${MIN_SIGNING_SECRET_LENGTH} characters long`]
    : problems;
}

function distinctSecretProblems(config: RawEnvironment): string[] {
  const access = readValue(config, 'JWT_ACCESS_SECRET');
  return access !== undefined &&
    access === readValue(config, 'JWT_REFRESH_SECRET')
    ? ['JWT_ACCESS_SECRET, JWT_REFRESH_SECRET: must differ']
    : [];
}

function proxyHopsProblems(config: RawEnvironment): string[] {
  const value = readValue(config, 'TRUST_PROXY_HOPS');
  return value === undefined || /^(?:\d|10)$/.test(value)
    ? []
    : ['TRUST_PROXY_HOPS: must be an integer from 0 to 10'];
}

function examplePortfolioProblems(config: RawEnvironment): string[] {
  const value = readValue(config, 'EXAMPLE_PORTFOLIO');
  return value === undefined || findUsernameProblem(value) === null
    ? []
    : ['EXAMPLE_PORTFOLIO: must be a valid username'];
}

function registrationProblems(config: RawEnvironment): string[] {
  const value = readValue(config, 'REGISTRATION');
  return value === undefined || value === 'open' || value === 'closed'
    ? []
    : ['REGISTRATION: must be open or closed'];
}

function legalProblems(config: RawEnvironment): string[] {
  const missing =
    config.NODE_ENV === 'production'
      ? LEGAL_KEYS.flatMap((key) => requiredValue(config, key))
      : [];
  const email = readValue(config, 'LEGAL_CONTACT_EMAIL');
  const isAddress =
    email === undefined ||
    (email.length <= MAX_EMAIL_LENGTH && CONTACT_EMAIL_PATTERN.test(email));
  return isAddress
    ? missing
    : [...missing, 'LEGAL_CONTACT_EMAIL: must be an e-mail address'];
}

function turnstileProblems(config: RawEnvironment): string[] {
  const isProduction = config.NODE_ENV === 'production';
  const isUnset = TURNSTILE_KEYS.every(
    (key) => readValue(config, key) === undefined,
  );
  if (!isProduction && isUnset) {
    return [];
  }
  return TURNSTILE_KEYS.flatMap((key) => {
    const problems = requiredSecret(config, key);
    const isTestKey =
      isProduction &&
      TURNSTILE_TEST_KEY_PATTERN.test(readValue(config, key) ?? '');
    return isTestKey ? [`${key}: is a Turnstile test key`] : problems;
  });
}

function formatProblems(
  config: RawEnvironment,
  key: string,
  pattern: RegExp,
  expected: string,
): string[] {
  const value = readValue(config, key);
  if (value === undefined) {
    return [`${key}: is required`];
  }
  return pattern.test(value) ? [] : [`${key}: must be ${expected}`];
}

function cloudflareAiProblems(config: RawEnvironment): string[] {
  return CLOUDFLARE_AI_KEYS.every((key) => readValue(config, key) === undefined)
    ? []
    : [
        ...formatProblems(
          config,
          'CLOUDFLARE_ACCOUNT_ID',
          CLOUDFLARE_ACCOUNT_ID_PATTERN,
          '32 hexadecimal characters',
        ),
        ...requiredSecret(config, 'CLOUDFLARE_AI_TOKEN'),
        ...formatProblems(
          config,
          'CLOUDFLARE_AI_MODEL',
          CLOUDFLARE_AI_MODEL_PATTERN,
          'a Workers AI model, such as @cf/author/model',
        ),
      ];
}

function portProblems(config: RawEnvironment, key: string): string[] {
  const value = readValue(config, key);
  return value === undefined ||
    (/^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 65535)
    ? []
    : [`${key}: must be an integer from 1 to 65535`];
}

function originProblems(config: RawEnvironment, key: string): string[] {
  const value = readValue(config, key);
  if (value === undefined) {
    return [`${key}: is required`];
  }
  const url = URL.parse(value);
  const isOrigin =
    url !== null &&
    (url.protocol === 'http:' || url.protocol === 'https:') &&
    url.origin === value;
  return isOrigin
    ? []
    : [`${key}: must be an http(s) origin without a trailing slash`];
}

function originSeparationProblems(config: RawEnvironment): string[] {
  const [app, site, projects] = ORIGIN_KEYS.map(
    (key) => new URL(readValue(config, key)!).hostname,
  );
  const problems: string[] = [];
  if (app === site || app === projects) {
    problems.push(
      'APP_ORIGIN: host must differ from those of SITE_ORIGIN and PROJECTS_ORIGIN',
    );
  }
  const suffix = `.${projects}`;
  const readsAsProject = (host: string) =>
    host.endsWith(suffix) &&
    PUBLIC_ID_PATTERN.test(host.slice(0, -suffix.length));
  if ([app, site].some(readsAsProject)) {
    problems.push(
      'APP_ORIGIN, SITE_ORIGIN: hosts must not look like a playable project host',
    );
  }
  if (config.NODE_ENV === 'production' && projects.endsWith(`.${app}`)) {
    problems.push(
      'PROJECTS_ORIGIN: must not be a subdomain of APP_ORIGIN in production',
    );
  }
  return problems;
}

export function validateEnvironment(config: RawEnvironment): RawEnvironment {
  const invalidOrigins = ORIGIN_KEYS.flatMap((key) =>
    originProblems(config, key),
  );
  const problems = [
    ...requiredValue(config, 'APP_NAME'),
    ...invalidOrigins,
    ...(invalidOrigins.length === 0 ? originSeparationProblems(config) : []),
    ...CONNECTION_KEYS.flatMap((key) => requiredValue(config, key)),
    ...PORT_KEYS.flatMap((key) => portProblems(config, key)),
    ...requiredSecret(config, 'DB_PASSWORD'),
    ...requiredSecret(config, 'MINIO_SECRET_KEY'),
    ...signingSecretProblems(config, 'JWT_ACCESS_SECRET'),
    ...signingSecretProblems(config, 'JWT_REFRESH_SECRET'),
    ...distinctSecretProblems(config),
    ...requiredSecret(config, 'GITHUB_CLIENT_ID'),
    ...requiredSecret(config, 'GITHUB_CLIENT_SECRET'),
    ...proxyHopsProblems(config),
    ...examplePortfolioProblems(config),
    ...registrationProblems(config),
    ...legalProblems(config),
    ...turnstileProblems(config),
    ...cloudflareAiProblems(config),
  ];
  if (problems.length > 0) {
    throw new InvalidEnvironmentException(problems);
  }
  return config;
}
