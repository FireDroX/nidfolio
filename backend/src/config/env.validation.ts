import { InvalidEnvironmentException } from '../common/exceptions/config/invalid-environment.exception.js';
import { KNOWN_DEFAULT_SECRETS } from '../common/variables.global.js';

type RawEnvironment = Record<string, unknown>;

const ORIGIN_KEYS = ['APP_ORIGIN', 'SITE_ORIGIN', 'PROJECTS_ORIGIN'] as const;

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
    ...requiredSecret(config, 'DB_PASSWORD'),
    ...requiredSecret(config, 'MINIO_SECRET_KEY'),
  ];
  if (problems.length > 0) {
    throw new InvalidEnvironmentException(problems);
  }
  return config;
}
