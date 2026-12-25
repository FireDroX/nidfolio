import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Inject,
  Param,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentAccount } from '../common/decorators/current-account.decorator.js';
import { GithubFoldersRateLimit } from '../common/decorators/github-folders-rate-limit.decorator.js';
import { GithubImportRateLimit } from '../common/decorators/github-import-rate-limit.decorator.js';
import { RepositoryNotFoundException } from '../common/exceptions/projects/repository-not-found.exception.js';
import { SessionGuard } from '../common/guards/session.guard.js';
import { SchemaValidationPipe } from '../common/pipes/schema-validation.pipe.js';
import type { Origins } from '../origins/origins.interface.js';
import { PortfoliosService } from '../portfolios/services/portfolios.service.js';
import { User } from '../users/entities/user.entity.js';
import type { GithubFoldersResponseDto } from './dto/github-folders-response.dto.js';
import type { GithubImportResponseDto } from './dto/github-import-response.dto.js';
import type { GithubRepositoriesResponseDto } from './dto/github-repositories-response.dto.js';
import {
  IMPORT_GITHUB_REPOSITORIES_SCHEMA,
  ImportGithubRepositoriesDto,
} from './dto/import-github-repositories.dto.js';
import { toProjectResponse } from './mappers/project-response.mapper.js';
import { GithubImportsService } from './services/github-imports.service.js';

const REPOSITORY_ID = /^[1-9]\d*$/;

@Controller('portfolio/projects/github')
@UseGuards(SessionGuard)
export class GithubImportsController {
  constructor(
    private readonly portfolios: PortfoliosService,
    private readonly imports: GithubImportsService,
    @Inject('Origins') private readonly origins: Origins,
  ) {}

  @Get()
  async list(
    @CurrentAccount() account: User,
  ): Promise<GithubRepositoriesResponseDto> {
    const { id } = await this.portfolios.getOwn(account.id);
    const { repositories, truncated } = await this.imports.list(account.id, id);
    return {
      repositories: repositories.map(
        ({
          id,
          name,
          description,
          language,
          url,
          fork,
          pushedAt,
          imported,
        }) => ({
          id,
          name,
          description,
          language,
          url,
          fork,
          pushedAt,
          imported,
        }),
      ),
      truncated,
    };
  }

  @Get(':repositoryId/folders')
  @GithubFoldersRateLimit()
  folders(
    @CurrentAccount() account: User,
    @Param('repositoryId') repositoryId: string,
  ): Promise<GithubFoldersResponseDto> {
    const id = Number(repositoryId);
    if (!REPOSITORY_ID.test(repositoryId) || !Number.isSafeInteger(id)) {
      throw new RepositoryNotFoundException();
    }
    return this.imports.findFolders(account.id, id);
  }

  @Post()
  @GithubImportRateLimit()
  async import(
    @CurrentAccount() account: User,
    @Body(new SchemaValidationPipe(IMPORT_GITHUB_REPOSITORIES_SCHEMA))
    { repositories }: ImportGithubRepositoriesDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<GithubImportResponseDto> {
    const portfolio = await this.portfolios.getOwn(account.id);
    const imported = await this.imports.import(
      account.id,
      portfolio,
      repositories,
    );
    const results = imported.map((result) =>
      'project' in result
        ? {
            id: result.id,
            status: HttpStatus.CREATED,
            project: toProjectResponse(
              result.project,
              portfolio.username,
              this.origins.site,
            ),
          }
        : {
            id: result.id,
            status: result.error.getStatus(),
            error: result.error.message,
          },
    );
    const [first] = results;
    if (results.every((result) => 'error' in result) && 'error' in first) {
      response.status(first.status);
      return { results, error: first.error };
    }
    return { results };
  }
}
