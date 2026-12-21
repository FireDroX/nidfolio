import { Inject, Injectable } from '@nestjs/common';
import { ProjectNotFoundException } from '../../common/exceptions/projects/project-not-found.exception.js';
import { PUBLIC_ID_PATTERN } from '../../common/variables.global.js';
import type { Project } from '../entities/project.entity.js';
import type { ProjectRepository } from '../persistence/project.repository.js';

@Injectable()
export class ProjectsService {
  constructor(
    @Inject('ProjectsRepository')
    private readonly projects: ProjectRepository,
  ) {}

  findPublished(portfolioId: number): Promise<Project[]> {
    return this.projects.findPublished(portfolioId);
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
}
