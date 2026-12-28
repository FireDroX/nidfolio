import {
  HttpException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  GithubRepositoriesClient,
  type GithubRepository,
  type GithubRepositoryList,
  type GithubSiteFolders,
} from '../../auth/services/github-repositories-client.service.js';
import { NoGithubAccountException } from '../../common/exceptions/projects/no-github-account.exception.js';
import { ProjectLimitReachedException } from '../../common/exceptions/projects/project-limit-reached.exception.js';
import { RepositoryNotFoundException } from '../../common/exceptions/projects/repository-not-found.exception.js';
import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import { UsersService } from '../../users/services/users.service.js';
import type { Project } from '../entities/project.entity.js';
import { toGithubProject } from '../mappers/github-project.mapper.js';
import type { ProjectRepository } from '../persistence/project.repository.js';
import { createPublicId } from '../public-id.js';

const CACHE_MS = 5 * 60_000;
const CACHE_SIZE = 200;
const IMPORT_DEADLINE_MS = 45_000;
const FOLDERS_DEADLINE_MS = 30_000;
const DOWNLOAD_DEADLINE_MS = 60_000;

export interface ImportableRepositories {
  repositories: (GithubRepository & { imported: boolean })[];
  truncated: boolean;
}

export type ImportResult =
  { id: number; project: Project } | { id: number; error: HttpException };

interface CachedList {
  expiresAt: number;
  list: Promise<GithubRepositoryList>;
}

@Injectable()
export class GithubImportsService {
  private readonly cache = new Map<string, CachedList>();

  constructor(
    private readonly github: GithubRepositoriesClient,
    private readonly users: UsersService,
    @Inject('ProjectsRepository')
    private readonly projects: ProjectRepository,
  ) {}

  async list(
    userId: number,
    portfolioId: number,
  ): Promise<ImportableRepositories> {
    const accountId = await this.findGithubId(userId);
    const { repositories, truncated } = await this.findRepositories(accountId);
    const projects = await this.projects.findAll(portfolioId);
    const imported = new Set(projects.map(({ githubRepoId }) => githubRepoId));
    return {
      repositories: repositories.map((repository) => ({
        ...repository,
        imported: imported.has(String(repository.id)),
      })),
      truncated,
    };
  }

  async import(
    userId: number,
    portfolio: Portfolio,
    repositoryIds: number[],
  ): Promise<ImportResult[]> {
    const accountId = await this.findGithubId(userId);
    const signal = AbortSignal.timeout(IMPORT_DEADLINE_MS);
    const results: ImportResult[] = [];
    let stopped: HttpException | undefined;
    for (const id of repositoryIds) {
      if (stopped) {
        results.push({ id, error: stopped });
        continue;
      }
      try {
        const project = await this.importOne(accountId, portfolio, id, signal);
        results.push({ id, project });
      } catch (error) {
        if (!(error instanceof HttpException)) {
          throw error;
        }
        if (
          error instanceof ServiceUnavailableException ||
          error instanceof ProjectLimitReachedException
        ) {
          stopped = error;
        }
        results.push({ id, error });
      }
    }
    return results;
  }

  async findFolders(
    userId: number,
    repositoryId: number,
  ): Promise<GithubSiteFolders> {
    const found = await this.github.findSiteFolders(
      await this.findGithubId(userId),
      repositoryId,
      AbortSignal.timeout(FOLDERS_DEADLINE_MS),
    );
    if (found === null) {
      throw new RepositoryNotFoundException();
    }
    return found;
  }

  async downloadRepository(
    userId: number,
    repositoryId: number,
    target: string,
    maxBytes: number,
    signal: AbortSignal,
  ): Promise<string> {
    const downloaded = await this.github.downloadArchive(
      await this.findGithubId(userId),
      repositoryId,
      target,
      maxBytes,
      AbortSignal.any([signal, AbortSignal.timeout(DOWNLOAD_DEADLINE_MS)]),
    );
    if (downloaded === null) {
      throw new RepositoryNotFoundException();
    }
    return downloaded.url;
  }

  private async importOne(
    accountId: string,
    { id: portfolioId, defaultLocale }: Portfolio,
    repositoryId: number,
    signal: AbortSignal,
  ): Promise<Project> {
    const repository = await this.github.findPublicRepository(
      accountId,
      repositoryId,
      signal,
    );
    if (repository === null) {
      throw new RepositoryNotFoundException();
    }
    return this.projects.createFromGithub(
      portfolioId,
      toGithubProject(repository, createPublicId(), defaultLocale),
      String(repositoryId),
    );
  }

  private async findGithubId(userId: number): Promise<string> {
    const accounts = await this.users.findOauthAccounts(userId);
    const linked = accounts.find(({ provider }) => provider === 'github');
    if (!linked) {
      throw new NoGithubAccountException();
    }
    return linked.providerUserId;
  }

  private findRepositories(accountId: string): Promise<GithubRepositoryList> {
    const cached = this.cache.get(accountId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.list;
    }
    this.cache.delete(accountId);
    if (this.cache.size >= CACHE_SIZE) {
      this.cache.delete(this.cache.keys().next().value!);
    }
    const entry = {
      expiresAt: Date.now() + CACHE_MS,
      list: this.github.listPublicRepositories(accountId),
    };
    this.cache.set(accountId, entry);
    entry.list.catch(() => {
      if (this.cache.get(accountId) === entry) {
        this.cache.delete(accountId);
      }
    });
    return entry.list;
  }
}
