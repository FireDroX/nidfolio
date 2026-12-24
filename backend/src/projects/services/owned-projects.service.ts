import { Inject, Injectable, Logger } from '@nestjs/common';
import { ProjectNotFoundException } from '../../common/exceptions/projects/project-not-found.exception.js';
import { InvalidRequestException } from '../../common/exceptions/validation/invalid-request.exception.js';
import { PUBLIC_ID_PATTERN } from '../../common/variables.global.js';
import type { StorageService } from '../../storage/services/storage.service.js';
import type {
  CreateBundleProjectDto,
  CreateProjectDto,
} from '../dto/create-project.dto.js';
import type { ProjectQuotaResponseDto } from '../dto/project-quota-response.dto.js';
import type { UpdateProjectDto } from '../dto/update-project.dto.js';
import type { Project, ProjectSource } from '../entities/project.entity.js';
import type {
  NewProject,
  ProjectChanges,
  ProjectRepository,
} from '../persistence/project.repository.js';
import { usedStorage } from '../plan-limits.js';
import { projectFolder } from '../project-folder.js';
import { toProjectSlug } from '../project-slug.js';
import { createPublicId } from '../public-id.js';

function trimAll(values: string[]): string[] {
  return values.map((value) => value.trim());
}

function assertWebAddresses(
  addresses: Pick<UpdateProjectDto, 'repoUrl' | 'demoUrl'>,
): void {
  for (const field of ['repoUrl', 'demoUrl'] as const) {
    const address = addresses[field];
    if (typeof address !== 'string') {
      continue;
    }
    const url = URL.parse(address);
    if (url?.protocol !== 'https:' || url.username || url.password) {
      throw new InvalidRequestException('Invalid field', field);
    }
  }
}

export function assertPublicId(publicId: string): void {
  if (!PUBLIC_ID_PATTERN.test(publicId)) {
    throw new ProjectNotFoundException();
  }
}

export function toNewProject(
  input: CreateProjectDto | CreateBundleProjectDto,
  publicId: string,
  source: ProjectSource,
): NewProject {
  assertWebAddresses(input);
  const name = input.name.trim();
  return {
    publicId,
    slug: input.slug ?? toProjectSlug(name, publicId),
    source,
    name,
    description: input.description ?? {},
    type: input.type ?? null,
    stack: trimAll(input.stack ?? []),
    contributors: trimAll(input.contributors ?? []),
    repoUrl: input.repoUrl ?? null,
    demoUrl: input.demoUrl ?? null,
    published: input.published ?? true,
    featured: input.featured ?? false,
  };
}

@Injectable()
export class OwnedProjectsService {
  private readonly logger = new Logger(OwnedProjectsService.name);

  constructor(
    @Inject('ProjectsRepository')
    private readonly projects: ProjectRepository,
    @Inject('StorageService') private readonly storage: StorageService,
  ) {}

  list(portfolioId: number): Promise<Project[]> {
    return this.projects.findAll(portfolioId);
  }

  async get(portfolioId: number, publicId: string): Promise<Project> {
    assertPublicId(publicId);
    const project = await this.projects.findOne(portfolioId, publicId);
    if (project === null) {
      throw new ProjectNotFoundException();
    }
    return project;
  }

  async getQuota(
    userId: number,
    portfolioId: number,
  ): Promise<ProjectQuotaResponseDto> {
    const [plan, projects] = await Promise.all([
      this.projects.findPlan(userId),
      this.projects.findAll(portfolioId),
    ]);
    return {
      maxProjects: plan.maxProjects,
      maxBundleBytes: Number(plan.maxBundleBytes),
      maxStorageBytes: Number(plan.maxStorageBytes),
      usedStorageBytes: usedStorage(projects),
    };
  }

  async create(portfolioId: number, input: CreateProjectDto): Promise<Project> {
    return this.projects.create(
      portfolioId,
      toNewProject(input, createPublicId(), input.source),
    );
  }

  async update(
    portfolioId: number,
    publicId: string,
    input: UpdateProjectDto,
  ): Promise<Project> {
    assertPublicId(publicId);
    assertWebAddresses(input);
    const { name, stack, contributors, ...rest } = input;
    const changes: ProjectChanges = {
      ...rest,
      ...(name !== undefined && { name: name.trim() }),
      ...(stack && { stack: trimAll(stack) }),
      ...(contributors && { contributors: trimAll(contributors) }),
    };
    return this.projects.update(
      portfolioId,
      publicId,
      changes,
      ({ source }) => {
        if (changes.demoUrl === null && source === 'link') {
          throw new InvalidRequestException('Invalid field', 'demoUrl');
        }
        if (changes.repoUrl === null && source === 'github') {
          throw new InvalidRequestException('Invalid field', 'repoUrl');
        }
      },
    );
  }

  reorder(portfolioId: number, publicIds: string[]): Promise<Project[]> {
    return this.projects.reorder(portfolioId, publicIds);
  }

  async delete(portfolioId: number, publicId: string): Promise<void> {
    assertPublicId(publicId);
    await this.projects.delete(portfolioId, publicId);
    try {
      const folder = projectFolder(portfolioId, publicId);
      await this.storage.deleteMany(await this.storage.listKeys(`${folder}/`));
    } catch {
      this.logger.error(
        `The files of the deleted project ${publicId} could not be removed`,
      );
    }
  }
}
