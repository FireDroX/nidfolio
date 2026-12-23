import { InvalidEnvironmentException } from '../common/exceptions/config/invalid-environment.exception.js';
import { KNOWN_DEFAULT_SECRETS } from '../common/variables.global.js';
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

function isSameOrSubdomain(hostname: string, parent: string): boolean {
  return hostname === parent || hostname.endsWith(`.${parent}`);
}

function originSeparationProblems(config: RawEnvironment): string[] {
  const [app, site, projects] = ORIGIN_KEYS.map(
    (key) => new URL(readValue(config, key)!).hostname,
  );
  if (new Set([app, site, projects]).size < ORIGIN_KEYS.length) {
    return ['APP_ORIGIN, SITE_ORIGIN, PROJECTS_ORIGIN: hosts must differ'];
  }
  const sharesDomain = [app, site].some(
    (host) =>
      isSameOrSubdomain(projects, host) || isSameOrSubdomain(host, projects),
  );
  return config.NODE_ENV === 'production' && sharesDomain
    ? ['PROJECTS_ORIGIN: must be on another domain name in production']
    : [];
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
  ];
  if (problems.length > 0) {
    throw new InvalidEnvironmentException(problems);
  }
  return config;
}
