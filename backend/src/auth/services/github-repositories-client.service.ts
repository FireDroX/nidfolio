import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GithubRequestError } from '../../common/exceptions/auth/github-request.error.js';
import { GithubOutageException } from '../../common/exceptions/projects/github-outage.exception.js';
import { GithubRateLimitedException } from '../../common/exceptions/projects/github-rate-limited.exception.js';
import { GithubTimeoutException } from '../../common/exceptions/projects/github-timeout.exception.js';
import type { Origins } from '../../origins/origins.interface.js';
import {
  GITHUB_API_URL,
  githubApiHeaders,
  requestGithub,
} from './github-http.js';

const PAGE_SIZE = 100;
const MAX_PAGES = 5;
const LIST_DEADLINE_MS = 30_000;
const DEFAULT_PAUSE_MS = 60_000;
const MAX_PAUSE_MS = 3_600_000;
const HIDDEN_STATUSES: ReadonlySet<number | undefined> = new Set([404, 451]);
const HTML_URL_PREFIX = 'https://github.com/';
const HTML_URL_LENGTH = 500;
const LOGIN_LENGTH = 64;

export interface GithubRepository {
  id: number;
  name: string;
  description: string | null;
  language: string | null;
  url: string;
  homepage: string | null;
  fork: boolean;
  pushedAt: string | null;
}

export interface GithubRepositoryDetails extends GithubRepository {
  languages: string[];
}

export interface GithubRepositoryList {
  repositories: GithubRepository[];
  truncated: boolean;
}

function malformed(): GithubRequestError {
  return new GithubRequestError('unavailable', 'malformed answer');
}

function toRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw malformed();
  }
  return value as Record<string, unknown>;
}

function isId(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) > 0;
}

function isOptionalText(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isPublicAndOwned(value: unknown, accountId: string): boolean {
  const { private: hidden, owner } = toRecord(value);
  const { id } = toRecord(owner);
  if (typeof hidden !== 'boolean' || !isId(id)) {
    throw malformed();
  }
  return !hidden && id === Number(accountId);
}

function toRepository(value: unknown): GithubRepository {
  const {
    id,
    name,
    description,
    language,
    html_url: url,
    homepage,
    fork,
    pushed_at: pushedAt,
  } = toRecord(value);
  if (
    !isId(id) ||
    typeof name !== 'string' ||
    name === '' ||
    !isOptionalText(description) ||
    !isOptionalText(language) ||
    typeof url !== 'string' ||
    !url.startsWith(HTML_URL_PREFIX) ||
    url.length > HTML_URL_LENGTH ||
    !isOptionalText(homepage) ||
    typeof fork !== 'boolean' ||
    !isOptionalText(pushedAt) ||
    (pushedAt !== null && Number.isNaN(Date.parse(pushedAt)))
  ) {
    throw malformed();
  }
  return {
    id,
    name,
    description,
    language,
    url,
    homepage,
    fork,
    pushedAt,
  };
}

function toLanguages(value: unknown): string[] {
  const entries = Object.entries(toRecord(value));
  if (!entries.every(([, bytes]) => Number.isFinite(bytes))) {
    throw malformed();
  }
  return entries
    .sort(([, first], [, second]) => (second as number) - (first as number))
    .map(([language]) => language);
}

@Injectable()
export class GithubRepositoriesClient {
  private readonly logger = new Logger(GithubRepositoriesClient.name);
  private readonly headers: Record<string, string>;
  private pausedUntil = 0;

  constructor(config: ConfigService, @Inject('Origins') origins: Origins) {
    const credentials = [
      config.getOrThrow<string>('GITHUB_CLIENT_ID'),
      config.getOrThrow<string>('GITHUB_CLIENT_SECRET'),
    ].join(':');
    this.headers = githubApiHeaders(
      origins.appName,
      `Basic ${Buffer.from(credentials).toString('base64')}`,
    );
  }

  listPublicRepositories(accountId: string): Promise<GithubRepositoryList> {
    return this.reporting(async () => {
      const signal = AbortSignal.timeout(LIST_DEADLINE_MS);
      const login = await this.findLogin(accountId, signal);
      if (login === null) {
        return { repositories: [], truncated: false };
      }
      const path = `/users/${encodeURIComponent(login)}/repos?type=owner&sort=pushed&per_page=${PAGE_SIZE}`;
      const repositories: GithubRepository[] = [];
      let truncated = false;
      for (let page = 1; page <= MAX_PAGES; page += 1) {
        const { body, headers } = await this.read(
          `${path}&page=${page}`,
          signal,
        );
        if (!Array.isArray(body)) {
          throw malformed();
        }
        repositories.push(
          ...body
            .filter((entry) => isPublicAndOwned(entry, accountId))
            .map(toRepository),
        );
        if (body.length < PAGE_SIZE) {
          break;
        }
        truncated =
          page === MAX_PAGES &&
          (headers.get('link')?.includes('rel="next"') ?? false);
      }
      return { repositories, truncated };
    });
  }

  findPublicRepository(
    accountId: string,
    repositoryId: number,
    signal: AbortSignal,
  ): Promise<GithubRepositoryDetails | null> {
    return this.reporting(async () => {
      const path = `/repositories/${repositoryId}`;
      const answer = await this.readIfVisible(path, signal);
      if (answer === null || !isPublicAndOwned(answer.body, accountId)) {
        return null;
      }
      const repository = toRepository(answer.body);
      const languages = await this.readIfVisible(`${path}/languages`, signal);
      return (
        languages && {
          ...repository,
          languages: toLanguages(languages.body),
        }
      );
    });
  }

  private async findLogin(
    accountId: string,
    signal: AbortSignal,
  ): Promise<string | null> {
    try {
      const { body } = await this.read(`/user/${accountId}`, signal);
      const { login } = toRecord(body);
      if (
        typeof login !== 'string' ||
        login === '' ||
        login.length > LOGIN_LENGTH
      ) {
        throw malformed();
      }
      return login;
    } catch (error) {
      if (error instanceof GithubRequestError && error.status === 404) {
        return null;
      }
      throw error;
    }
  }

  private async readIfVisible(
    path: string,
    signal: AbortSignal,
  ): Promise<{ body: unknown } | null> {
    try {
      return await this.read(path, signal);
    } catch (error) {
      if (
        error instanceof GithubRequestError &&
        (error.reason === 'blocked' ||
          (error.reason === 'unavailable' && HIDDEN_STATUSES.has(error.status)))
      ) {
        return null;
      }
      throw error;
    }
  }

  private async read(path: string, signal: AbortSignal) {
    if (Date.now() < this.pausedUntil) {
      throw new GithubRateLimitedException();
    }
    try {
      return await requestGithub(
        `${GITHUB_API_URL}${path}`,
        { headers: this.headers },
        signal,
      );
    } catch (error) {
      if (
        error instanceof GithubRequestError &&
        error.reason === 'rate_limited'
      ) {
        const pause = Math.min(
          error.retryAfterMs ?? DEFAULT_PAUSE_MS,
          MAX_PAUSE_MS,
        );
        this.pausedUntil = Math.max(this.pausedUntil, Date.now() + pause);
      }
      throw error;
    }
  }

  private async reporting<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (!(error instanceof GithubRequestError)) {
        throw error;
      }
      const { reason, detail } = error;
      this.logger.warn(`github_${reason}: ${detail}`);
      if (reason === 'rate_limited') {
        throw new GithubRateLimitedException();
      }
      if (reason === 'timeout') {
        throw new GithubTimeoutException();
      }
      throw new GithubOutageException();
    }
  }
}
