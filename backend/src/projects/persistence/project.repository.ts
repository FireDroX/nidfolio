import type { Plan } from '../../plans/entities/plan.entity.js';
import type { Project, ProjectSource } from '../entities/project.entity.js';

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

export interface Bundle {
  key: string;
  bytes: number;
}

export interface PublishedPage {
  username: string;
  slug: string;
}

export type PublishedSlug = Pick<Project, 'portfolioId' | 'slug'>;

export interface ReplacedBundle {
  project: Project;
  previousKey: string | null;
}

export interface ProjectRepository {
  findPublished(portfolioId: number): Promise<Project[]>;
  findPublishedSlugs(portfolioIds: number[]): Promise<PublishedSlug[]>;
  findPublishedByPublicId(publicId: string): Promise<Project | null>;
  findPublishedPage(publicId: string): Promise<PublishedPage | null>;
  findAll(portfolioId: number): Promise<Project[]>;
  findOne(portfolioId: number, publicId: string): Promise<Project | null>;
  create(portfolioId: number, project: NewProject): Promise<Project>;
  createFromGithub(
    portfolioId: number,
    project: NewProject,
    githubRepoId: string,
  ): Promise<Project>;
  update(
    portfolioId: number,
    publicId: string,
    changes: ProjectChanges,
    assertAllowed: (current: Project) => void,
  ): Promise<Project>;
  reorder(portfolioId: number, publicIds: string[]): Promise<Project[]>;
  delete(portfolioId: number, publicId: string): Promise<void>;
  updateImage(
    portfolioId: number,
    publicId: string,
    change: (current: string | null) => string | null,
  ): Promise<string | null>;
  findPlan(userId: number): Promise<Plan>;

  findPlanByCode(code: string): Promise<Plan>;
  createWithBundle(
    portfolioId: number,
    project: NewProject,
    bundle: Bundle,
  ): Promise<Project>;
  replaceBundle(
    portfolioId: number,
    publicId: string,
    bundle: Bundle,
  ): Promise<ReplacedBundle>;
  removeBundle(
    portfolioId: number,
    publicId: string,
    sourceWithout: (current: Project) => ProjectSource,
  ): Promise<string | null>;
}
