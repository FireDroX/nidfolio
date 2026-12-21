import type { Project } from '../entities/project.entity.js';

export interface ProjectRepository {
  findPublished(portfolioId: number): Promise<Project[]>;
  findPublishedByPublicId(publicId: string): Promise<Project | null>;
}
