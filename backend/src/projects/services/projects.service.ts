import { Inject, Injectable } from '@nestjs/common';
import { ProjectNotFoundException } from '../../common/exceptions/projects/project-not-found.exception.js';
import { isSafeSegment } from '../../common/safe-segment.js';
import { PUBLIC_ID_PATTERN } from '../../common/variables.global.js';
import type { Plan } from '../../plans/entities/plan.entity.js';
import type { Project } from '../entities/project.entity.js';
import type {
  ProjectRepository,
  PublishedPage,
  PublishedSlug,
} from '../persistence/project.repository.js';

function isServablePart(part: string, index: number, all: string[]): boolean {
  const isTrailingSlash = part === '' && index === all.length - 1;
  return isTrailingSlash || isSafeSegment(part);
}

function toFileKey(bundleKey: string | null, segments: string[]): string {
  if (bundleKey === null || !segments.every(isServablePart)) {
    throw new ProjectNotFoundException();
  }
  const file = segments.join('/');
  return file === '' || file.endsWith('/')
    ? `${bundleKey}/${file}index.html`
    : `${bundleKey}/${file}`;
}

@Injectable()
export class ProjectsService {
  constructor(
    @Inject('ProjectsRepository')
    private readonly projects: ProjectRepository,
  ) {}

  findPlanByCode(code: string): Promise<Plan> {
    return this.projects.findPlanByCode(code);
  }

  findAll(portfolioId: number): Promise<Project[]> {
    return this.projects.findAll(portfolioId);
  }

  findPublished(portfolioId: number): Promise<Project[]> {
    return this.projects.findPublished(portfolioId);
  }

  findPublishedSlugs(portfolioIds: number[]): Promise<PublishedSlug[]> {
    return this.projects.findPublishedSlugs(portfolioIds);
  }

  async getPublishedByPublicId(publicId: string): Promise<Project> {
    const project = PUBLIC_ID_PATTERN.test(publicId)
      ? await this.projects.findPublishedByPublicId(publicId)
      : null;
    if (project === null) {
      throw new ProjectNotFoundException();
    }
    return project;
  }

  async getPublishedPage(publicId: string): Promise<PublishedPage> {
    const page = await this.projects.findPublishedPage(publicId);
    if (page === null) {
      throw new ProjectNotFoundException();
    }
    return page;
  }

  async getPublishedFileKey(
    publicId: string,
    segments: string[],
  ): Promise<string> {
    const { bundleKey } = await this.getPublishedByPublicId(publicId);
    return toFileKey(bundleKey, segments);
  }

  async getPreviewFileKey(
    portfolioId: number,
    publicId: string,
    segments: string[],
  ): Promise<string> {
    const project = await this.projects.findOne(portfolioId, publicId);
    return toFileKey(project?.published ? project.bundleKey : null, segments);
  }
}
