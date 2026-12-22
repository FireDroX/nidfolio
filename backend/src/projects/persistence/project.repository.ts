import type { Project } from '../entities/project.entity.js';

export type NewProject = Pick<
  Project,
  | 'publicId'
  | 'slug'
  | 'source'
  | 'name'
  | 'description'
  | 'type'
  | 'stack'
  | 'contributors'
  | 'repoUrl'
  | 'demoUrl'
  | 'published'
  | 'featured'
>;

export type ProjectChanges = Partial<Omit<NewProject, 'publicId' | 'source'>>;

export interface ProjectRepository {
  findPublished(portfolioId: number): Promise<Project[]>;
  findPublishedByPublicId(publicId: string): Promise<Project | null>;
  findAll(portfolioId: number): Promise<Project[]>;
  findOne(portfolioId: number, publicId: string): Promise<Project | null>;
  create(portfolioId: number, project: NewProject): Promise<Project>;
  update(
    portfolioId: number,
    publicId: string,
    changes: ProjectChanges,
    assertAllowed: (current: Project) => void,
  ): Promise<Project>;
  reorder(portfolioId: number, publicIds: string[]): Promise<Project[]>;
  delete(portfolioId: number, publicId: string): Promise<void>;
}
