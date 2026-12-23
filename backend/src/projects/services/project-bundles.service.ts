import { HttpException, Inject, Injectable, Logger } from '@nestjs/common';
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
import { UploadInProgressException } from '../../common/exceptions/projects/upload-in-progress.exception.js';
import { InvalidRequestException } from '../../common/exceptions/validation/invalid-request.exception.js';
import { SchemaValidationPipe } from '../../common/pipes/schema-validation.pipe.js';
import { PortfoliosService } from '../../portfolios/services/portfolios.service.js';
import {
  CREATE_BUNDLE_PROJECT_SCHEMA,
  type CreateBundleProjectDto,
} from '../dto/create-project.dto.js';
import type { Project, ProjectSource } from '../entities/project.entity.js';
import type { ProjectRepository } from '../persistence/project.repository.js';
import { assertProjectPlace, assertStorageFits } from '../plan-limits.js';
import { projectFolder } from '../project-folder.js';
import { createPublicId } from '../public-id.js';
import { withReceivedBundle } from './bundle-receiver.js';
import { assertPublicId, toNewProject } from './owned-projects.service.js';

const MAX_FILES = 2000;
const MAX_PATH_BYTES = 255;
export const MAX_UPLOAD_MS = 60 * 60 * 1000;

export interface UploadedBundle {
  project: Project;
  username: string;
  warnings: ArchiveWarning[];
}

function assertInTime(startedAt: number): void {
  if (Date.now() - startedAt > MAX_UPLOAD_MS) {
    throw new UploadExpiredException();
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
    return new BundleTooLargeException(error.message);
  }
  return error instanceof ArchiveException
    ? new InvalidBundleException(error.message)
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
  private readonly uploading = new Set<number>();

  constructor(
    @Inject('ProjectsRepository')
    private readonly projects: ProjectRepository,
    private readonly portfolios: PortfoliosService,
    private readonly archives: ArchivesService,
  ) {}

  create(userId: number, request: Request): Promise<UploadedBundle> {
    return this.oneAtATime(userId, async (startedAt) => {
      const { id, username } = await this.portfolios.getOwn(userId);
      const projects = await this.projects.findAll(id);
      const plan = await this.projects.findPlan(userId);
      assertProjectPlace(plan, projects.length);
      assertStorageFits(plan, projects, 1);
      const rules = {
        maxBytes: Number(plan.maxBundleBytes),
        withProject: true,
      };
      return withReceivedBundle(request, rules, async (received) => {
        const publicId = createPublicId();
        const project = toNewProject(
          parseProject(received.project!),
          publicId,
          'static',
        );
        const stored = await this.store(
          received.path,
          projectFolder(id, publicId),
          rules.maxBytes,
          startedAt,
        );
        const created = await this.commit(stored, startedAt, () =>
          this.projects.createWithBundle(id, project, stored),
        );
        return { project: created, username, warnings: stored.warnings };
      });
    });
  }

  replace(
    userId: number,
    publicId: string,
    request: Request,
  ): Promise<UploadedBundle> {
    return this.oneAtATime(userId, async (startedAt) => {
      const { id, username } = await this.portfolios.getOwn(userId);
      const projects = await this.projects.findAll(id);
      if (!projects.some((project) => project.publicId === publicId)) {
        throw new ProjectNotFoundException();
      }
      const plan = await this.projects.findPlan(userId);
      const others = projects.filter(
        (project) => project.publicId !== publicId,
      );
      assertStorageFits(plan, others, 1);
      const rules = {
        maxBytes: Number(plan.maxBundleBytes),
        withProject: false,
      };
      return withReceivedBundle(request, rules, async ({ path }) => {
        const stored = await this.store(
          path,
          projectFolder(id, publicId),
          rules.maxBytes,
          startedAt,
        );
        const { project, previousKey } = await this.commit(
          stored,
          startedAt,
          () => this.projects.replaceBundle(id, publicId, stored),
        );
        if (previousKey !== null) {
          await this.archives.remove(previousKey);
        }
        return { project, username, warnings: stored.warnings };
      });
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

  private async oneAtATime<T>(
    userId: number,
    upload: (startedAt: number) => Promise<T>,
  ): Promise<T> {
    if (this.uploading.has(userId)) {
      throw new UploadInProgressException();
    }
    this.uploading.add(userId);
    try {
      return await upload(Date.now());
    } finally {
      this.uploading.delete(userId);
    }
  }

  private async store(
    path: string,
    folder: string,
    maxBytes: number,
    startedAt: number,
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
        () => assertInTime(startedAt),
      );
    } catch (error) {
      throw toUploadError(error);
    }
  }

  private async commit<T>(
    { key }: StoredArchive,
    startedAt: number,
    save: () => Promise<T>,
  ): Promise<T> {
    try {
      assertInTime(startedAt);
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
