import {
  type GithubFailure,
  GithubRequestError,
} from '../../common/exceptions/auth/github-request.error.js';

export const GITHUB_API_URL = 'https://api.github.com';
const API_VERSION = '2022-11-28';
const TIMEOUT_MS = 10_000;
const RATE_LIMIT_MESSAGE = /rate limit|abuse detection/i;
const BLOCKED_MESSAGE = 'Repository access blocked';

export function githubApiHeaders(userAgent: string, authorization: string) {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: authorization,
    'User-Agent': userAgent,
    'X-GitHub-Api-Version': API_VERSION,
  };
}

function isRateLimited({ status, headers }: Response): boolean {
  return (
    status === 429 ||
    (status === 403 &&
      (headers.get('x-ratelimit-remaining') === '0' ||
        headers.has('retry-after')))
  );
}

function seconds(headers: Headers, name: string): number | undefined {
  const value = headers.get(name);
  return value !== null && /^\d+$/.test(value) ? Number(value) : undefined;
}

function retryDelay({ headers }: Response): number | undefined {
  const wait = seconds(headers, 'retry-after');
  if (wait !== undefined) {
    return wait * 1000;
  }
  const reset = seconds(headers, 'x-ratelimit-reset');
  return headers.get('x-ratelimit-remaining') !== '0' || reset === undefined
    ? undefined
    : Math.max(reset * 1000 - Date.now(), 0);
}

function failureOf(response: Response, body: unknown): GithubFailure {
  if (isRateLimited(response)) {
    return 'rate_limited';
  }
  if (response.status !== 403) {
    return 'unavailable';
  }
  const { message, block } = (body ?? {}) as Record<string, unknown>;
  if (typeof message === 'string' && RATE_LIMIT_MESSAGE.test(message)) {
    return 'rate_limited';
  }
  return message === BLOCKED_MESSAGE ||
    (typeof block === 'object' && block !== null)
    ? 'blocked'
    : 'unavailable';
}

function toRequestError(response: Response, body: unknown): GithubRequestError {
  const reason = failureOf(response, body);
  return new GithubRequestError(
    reason,
    `status ${response.status}`,
    response.status,
    reason === 'rate_limited' ? retryDelay(response) : undefined,
  );
}

export async function requestGithub(
  url: string,
  init: RequestInit,
  signal?: AbortSignal,
): Promise<{ body: unknown; headers: Headers }> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  let response: Response | undefined;
  let refusal: unknown;
  try {
    response = await fetch(url, {
      ...init,
      redirect: 'error',
      signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
    });
    if (response.ok) {
      return { body: await response.json(), headers: response.headers };
    }
    if (response.status === 403 && !isRateLimited(response)) {
      refusal = await response.json();
    }
  } catch (error) {
    throw new GithubRequestError(
      (error as Error | null)?.name === 'TimeoutError'
        ? 'timeout'
        : 'unavailable',
      response ? `status ${response.status}, unreadable answer` : 'no answer',
      response?.status,
    );
  }
  throw toRequestError(response, refusal);
}
