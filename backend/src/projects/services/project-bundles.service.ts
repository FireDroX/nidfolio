import { HttpException, Inject, Injectable, Logger } from '@nestjs/common';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Request } from 'express';
import type {
  ArchiveWarning,
  StoredArchive,
} from '../../archives/archives.interface.js';
import { ArchivesService } from '../../archives/services/archives.service.js';
import { errorReason } from '../../common/error-reason.js';
import { ArchiveTooLargeException } from '../../common/exceptions/archives/archive-too-large.exception.js';
import { ArchiveException } from '../../common/exceptions/archives/archive.exception.js';
import { ExtractedTooLargeException } from '../../common/exceptions/archives/extracted-too-large.exception.js';
import { BundleTooLargeException } from '../../common/exceptions/projects/bundle-too-large.exception.js';
import { InvalidBundleException } from '../../common/exceptions/projects/invalid-bundle.exception.js';
import { LastProjectContentException } from '../../common/exceptions/projects/last-project-content.exception.js';
import { ProjectNotFoundException } from '../../common/exceptions/projects/project-not-found.exception.js';
import { UploadExpiredException } from '../../common/exceptions/projects/upload-expired.exception.js';
import { InvalidRequestException } from '../../common/exceptions/validation/invalid-request.exception.js';
import { SchemaValidationPipe } from '../../common/pipes/schema-validation.pipe.js';
import {
  MAX_UPLOAD_MS,
  withReceivedFile,
} from '../../common/uploads/file-receiver.js';
import { OneAtATime } from '../../common/uploads/one-at-a-time.js';
import { PortfoliosService } from '../../portfolios/services/portfolios.service.js';
import {
  CREATE_BUNDLE_PROJECT_SCHEMA,
  type CreateBundleProjectDto,
} from '../dto/create-project.dto.js';
import type {
  CreateFromRepositoryDto,
  ReplaceFromRepositoryDto,
} from '../dto/github-bundle.dto.js';
import type { Project, ProjectSource } from '../entities/project.entity.js';
import type { ProjectRepository } from '../persistence/project.repository.js';
import { assertProjectPlace, assertStorageFits } from '../plan-limits.js';
import { projectFolder } from '../project-folder.js';
import { createPublicId } from '../public-id.js';
import { GithubImportsService } from './github-imports.service.js';
import { assertPublicId, toNewProject } from './owned-projects.service.js';

const MAX_FILES = 2000;
const MAX_PATH_BYTES = 255;

export interface UploadedBundle {
  project: Project;
  username: string;
  warnings: ArchiveWarning[];
  ignored: string[];
}

interface Target {
  id: number;
  username: string;
  maxBytes: number;
}

function uploadRules(maxBytes: number, textPart: 'project' | null) {
  return {
    maxBytes,
    textPart,
    tooLarge: () => new BundleTooLargeException(),
  };
}

function incompleteUpload(): InvalidRequestException {
  return new InvalidRequestException('Incomplete upload', 'file');
}

function assertStillWanted(request: Request, startedAt: number): void {
  if (Date.now() - startedAt > MAX_UPLOAD_MS) {
    throw new UploadExpiredException();
  }
  if (request.socket.destroyed) {
    throw incompleteUpload();
  }
}

const projectPipe = new SchemaValidationPipe<CreateBundleProjectDto>(
  CREATE_BUNDLE_PROJECT_SCHEMA,
);

function parseProject(text: string): CreateBundleProjectDto {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    value = null;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new InvalidRequestException('Invalid field', 'project');
  }
  return projectPipe.transform(value);
}

function toUploadError(error: unknown): unknown {
  if (
    error instanceof ArchiveTooLargeException ||
    error instanceof ExtractedTooLargeException
  ) {
    return new BundleTooLargeException(error);
  }
  return error instanceof ArchiveException
    ? new InvalidBundleException(error)
    : error;
}

function sourceWithoutBundle({ source, demoUrl }: Project): ProjectSource {
  if (source !== 'static') {
    return source;
  }
  if (demoUrl === null) {
    throw new LastProjectContentException();
  }
  return 'link';
}

@Injectable()
export class ProjectBundlesService {
  private readonly logger = new Logger(ProjectBundlesService.name);
  private readonly uploads = new OneAtATime();

  constructor(
    @Inject('ProjectsRepository')
    private readonly projects: ProjectRepository,
    private readonly portfolios: PortfoliosService,
    private readonly archives: ArchivesService,
    private readonly imports: GithubImportsService,
  ) {}

  create(userId: number, request: Request): Promise<UploadedBundle> {
    return this.timed(userId, request, async (assertWanted) => {
      const target = await this.findNewTarget(userId);
      const rules = uploadRules(target.maxBytes, 'project');
      return withReceivedFile(request, rules, ({ path, text }) =>
        this.publishNew(target, path, parseProject(text!), assertWanted),
      );
    });
  }

  createFromRepository(
    userId: number,
    request: Request,
    { project, repositoryId, folder }: CreateFromRepositoryDto,
  ): Promise<UploadedBundle> {
    return this.timed(userId, request, async (assertWanted) => {
      const input = projectPipe.transform(project);
      const target = await this.findNewTarget(userId);
      return this.withRepository(
        userId,
        request,
        repositoryId,
        target.maxBytes,
        (path, url) =>
          this.publishNew(
            target,
            path,
            { ...input, repoUrl: input.repoUrl ?? url },
            assertWanted,
            folder,
          ),
      );
    });
  }

  replace(
    userId: number,
    publicId: string,
    request: Request,
  ): Promise<UploadedBundle> {
    return this.timed(userId, request, async (assertWanted) => {
      const target = await this.findExistingTarget(userId, publicId);
      const rules = uploadRules(target.maxBytes, null);
      return withReceivedFile(request, rules, ({ path }) =>
        this.publishReplacement(target, publicId, path, assertWanted),
      );
    });
  }

  replaceFromRepository(
    userId: number,
    publicId: string,
    request: Request,
    { repositoryId, folder }: ReplaceFromRepositoryDto,
  ): Promise<UploadedBundle> {
    return this.timed(userId, request, async (assertWanted) => {
      const target = await this.findExistingTarget(userId, publicId);
      return this.withRepository(
        userId,
        request,
        repositoryId,
        target.maxBytes,
        (path) =>
          this.publishReplacement(target, publicId, path, assertWanted, folder),
      );
    });
  }

  async remove(userId: number, publicId: string): Promise<void> {
    const { id } = await this.portfolios.getOwn(userId);
    assertPublicId(publicId);
    const previousKey = await this.projects.removeBundle(
      id,
      publicId,
      sourceWithoutBundle,
    );
    if (previousKey !== null) {
      await this.archives.remove(previousKey);
    }
  }

  private timed<T>(
    userId: number,
    request: Request,
    upload: (assertWanted: () => void) => Promise<T>,
  ): Promise<T> {
    return this.uploads.run(userId, () => {
      const startedAt = Date.now();
      return upload(() => assertStillWanted(request, startedAt));
    });
  }

  private async findNewTarget(userId: number): Promise<Target> {
    const { id, username } = await this.portfolios.getOwn(userId);
    const projects = await this.projects.findAll(id);
    const plan = await this.projects.findPlan(userId);
    assertProjectPlace(plan, projects.length);
    assertStorageFits(plan, projects, 1);
    return { id, username, maxBytes: Number(plan.maxBundleBytes) };
  }

  private async findExistingTarget(
    userId: number,
    publicId: string,
  ): Promise<Target> {
    const { id, username } = await this.portfolios.getOwn(userId);
    const projects = await this.projects.findAll(id);
    if (!projects.some((project) => project.publicId === publicId)) {
      throw new ProjectNotFoundException();
    }
    const plan = await this.projects.findPlan(userId);
    const others = projects.filter((project) => project.publicId !== publicId);
    assertStorageFits(plan, others, 1);
    return { id, username, maxBytes: Number(plan.maxBundleBytes) };
  }

  private async publishNew(
    { id, username, maxBytes }: Target,
    path: string,
    input: CreateBundleProjectDto,
    assertWanted: () => void,
    repositoryFolder?: string,
  ): Promise<UploadedBundle> {
    const publicId = createPublicId();
    const project = toNewProject(input, publicId, 'static');
    const stored = await this.store(
      path,
      projectFolder(id, publicId),
      maxBytes,
      assertWanted,
      repositoryFolder,
    );
    const created = await this.commit(stored, assertWanted, () =>
      this.projects.createWithBundle(id, project, stored),
    );
    const { warnings, ignored } = stored;
    return { project: created, username, warnings, ignored };
  }

  private async publishReplacement(
    { id, username, maxBytes }: Target,
    publicId: string,
    path: string,
    assertWanted: () => void,
    repositoryFolder?: string,
  ): Promise<UploadedBundle> {
    const stored = await this.store(
      path,
      projectFolder(id, publicId),
      maxBytes,
      assertWanted,
      repositoryFolder,
    );
    const { project, previousKey } = await this.commit(
      stored,
      assertWanted,
      () => this.projects.replaceBundle(id, publicId, stored),
    );
    if (previousKey !== null) {
      await this.archives.remove(previousKey);
    }
    const { warnings, ignored } = stored;
    return { project, username, warnings, ignored };
  }

  private async withRepository<T>(
    userId: number,
    { socket }: Request,
    repositoryId: number,
    maxBytes: number,
    use: (archivePath: string, url: string) => Promise<T>,
  ): Promise<T> {
    const directory = await mkdtemp(join(tmpdir(), 'repository-'));
    const download = new AbortController();
    const giveUp = () => download.abort(incompleteUpload());
    socket.once('close', giveUp);
    if (socket.destroyed) {
      giveUp();
    }
    try {
      const path = join(directory, 'archive.zip');
      let url: string;
      try {
        url = await this.imports.downloadRepository(
          userId,
          repositoryId,
          path,
          maxBytes,
          download.signal,
        );
      } catch (error) {
        throw toUploadError(error);
      }
      return await use(path, url);
    } finally {
      socket.off('close', giveUp);
      await rm(directory, { recursive: true, force: true }).catch(() =>
        this.logger.error(
          'The temporary folder of a repository could not be removed',
        ),
      );
    }
  }

  private async store(
    path: string,
    folder: string,
    maxBytes: number,
    assertWanted: () => void,
    repositoryFolder?: string,
  ): Promise<StoredArchive> {
    try {
      return await this.archives.store(
        path,
        folder,
        {
          archiveBytes: maxBytes,
          extractedBytes: maxBytes,
          files: MAX_FILES,
          pathLength: MAX_PATH_BYTES,
        },
        assertWanted,
        repositoryFolder,
      );
    } catch (error) {
      throw toUploadError(error);
    }
  }

  private async commit<T>(
    { key }: StoredArchive,
    assertWanted: () => void,
    save: () => Promise<T>,
  ): Promise<T> {
    try {
      assertWanted();
      return await save();
    } catch (error) {
      if (error instanceof HttpException) {
        await this.archives.remove(key);
      } else {
        this.logger.error(
          `An upload could not be confirmed, its files are left to the cleanup: ${errorReason(error)}`,
        );
      }
      throw error;
    }
  }
}
