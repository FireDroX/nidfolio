import { Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ProjectImageNotFoundException } from '../../common/exceptions/projects/project-image-not-found.exception.js';
import { OneAtATime } from '../../common/uploads/one-at-a-time.js';
import {
  type ImageSlot,
  StoredImagesService,
} from '../../images/services/stored-images.service.js';
import { PortfoliosService } from '../../portfolios/services/portfolios.service.js';
import type { Project } from '../entities/project.entity.js';
import type { ProjectRepository } from '../persistence/project.repository.js';
import { projectFolder } from '../project-folder.js';
import { OwnedProjectsService } from './owned-projects.service.js';

export const PROJECT_IMAGE_SIDE = 1600;

@Injectable()
export class ProjectImagesService {
  private readonly uploads = new OneAtATime();

  constructor(
    private readonly portfolios: PortfoliosService,
    private readonly projects: OwnedProjectsService,
    @Inject('ProjectsRepository')
    private readonly repository: ProjectRepository,
    private readonly images: StoredImagesService,
  ) {}

  async getKey(userId: number, publicId: string): Promise<string> {
    const { imageKey } = await this.getOwn(userId, publicId);
    if (imageKey === null) {
      throw new ProjectImageNotFoundException();
    }
    return imageKey;
  }

  replace(userId: number, publicId: string, request: Request): Promise<string> {
    return this.uploads.run(userId, async () => {
      const project = await this.getOwn(userId, publicId);
      return this.images.replace(
        request,
        {
          width: PROJECT_IMAGE_SIDE,
          height: PROJECT_IMAGE_SIDE,
          fit: 'inside',
        },
        `${projectFolder(project.portfolioId, publicId)}/image`,
        this.slot(project),
      );
    });
  }

  remove(userId: number, publicId: string): Promise<void> {
    return this.uploads.run(userId, async () => {
      const project = await this.getOwn(userId, publicId);
      await this.images.remove(this.slot(project));
    });
  }

  private async getOwn(userId: number, publicId: string): Promise<Project> {
    const { id } = await this.portfolios.getOwn(userId);
    return this.projects.get(id, publicId);
  }

  private slot({ portfolioId, publicId }: Project): ImageSlot {
    return (change) =>
      this.repository.updateImage(portfolioId, publicId, change);
  }
}
