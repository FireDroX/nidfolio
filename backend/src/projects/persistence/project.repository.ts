import type { Project } from '../entities/project.entity.js';

export interface ProjectRepository {
  findAll(portfolioId: number): Promise<Project[]>;
  findPublished(portfolioId: number): Promise<Project[]>;
  findPublishedByPublicId(publicId: string): Promise<Project | null>;
}
