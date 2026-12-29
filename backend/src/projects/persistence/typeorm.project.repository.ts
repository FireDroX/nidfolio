import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  EntityManager,
  In,
  QueryDeepPartialEntity,
  QueryFailedError,
  Repository,
} from 'typeorm';
import { PortfolioNotFoundException } from '../../common/exceptions/portfolios/portfolio-not-found.exception.js';
import { BundleTooLargeException } from '../../common/exceptions/projects/bundle-too-large.exception.js';
import { ProjectNotFoundException } from '../../common/exceptions/projects/project-not-found.exception.js';
import { ProjectSlugTakenException } from '../../common/exceptions/projects/project-slug-taken.exception.js';
import { RepositoryAlreadyImportedException } from '../../common/exceptions/projects/repository-already-imported.exception.js';
import { InvalidRequestException } from '../../common/exceptions/validation/invalid-request.exception.js';
import { Plan } from '../../plans/entities/plan.entity.js';
import { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import { User } from '../../users/entities/user.entity.js';
import { Project, ProjectSource } from '../entities/project.entity.js';
import { assertProjectPlace, assertStorageFits } from '../plan-limits.js';
import { toDistinctSlug } from '../project-slug.js';
import {
  Bundle,
  NewProject,
  ProjectChanges,
  ProjectRepository,
  PublishedPage,
  PublishedSlug,
  ReplacedBundle,
} from './project.repository.js';

const IN_ORDER = { position: 'ASC', id: 'ASC' } as const;

function isDuplicate(error: unknown, constraint: string): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }
  const { code, message } = error.driverError as Error & { code?: string };
  return code === 'ER_DUP_ENTRY' && message.includes(constraint);
}

@Injectable()
export class TypeOrmProjectRepository implements ProjectRepository {
  constructor(
    @InjectRepository(Project)
    private readonly repository: Repository<Project>,
  ) {}

  findPublished(portfolioId: number): Promise<Project[]> {
    return this.repository.find({
      where: { portfolioId, published: true },
      order: IN_ORDER,
    });
  }

  findPublishedSlugs(portfolioIds: number[]): Promise<PublishedSlug[]> {
    if (portfolioIds.length === 0) {
      return Promise.resolve([]);
    }
    return this.repository.find({
      select: { portfolioId: true, slug: true },
      where: { portfolioId: In(portfolioIds), published: true },
      order: { portfolioId: 'ASC', ...IN_ORDER },
    });
  }

  findPublishedByPublicId(publicId: string): Promise<Project | null> {
    return this.repository.findOneBy({
      publicId,
      published: true,
      portfolio: { status: 'published' },
    });
  }

  async findPublishedPage(publicId: string): Promise<PublishedPage | null> {
    const project = await this.repository.findOne({
      select: { id: true, slug: true, portfolio: { id: true, username: true } },
      relations: { portfolio: true },
      where: { publicId, published: true, portfolio: { status: 'published' } },
    });
    return (
      project && {
        username: project.portfolio.username,
        slug: project.slug,
      }
    );
  }

  findAll(portfolioId: number): Promise<Project[]> {
    return this.repository.find({ where: { portfolioId }, order: IN_ORDER });
  }

  findOne(portfolioId: number, publicId: string): Promise<Project | null> {
    return this.repository.findOneBy({ portfolioId, publicId });
  }

  create(portfolioId: number, project: NewProject): Promise<Project> {
    return this.write(portfolioId, async (manager, { userId }) => {
      const plan = await this.findPlanWith(manager, userId);
      return this.insert(manager, plan, { ...project, portfolioId });
    });
  }

  createFromGithub(
    portfolioId: number,
    project: NewProject,
    githubRepoId: string,
  ): Promise<Project> {
    return this.write(portfolioId, async (manager, { userId }) => {
      if (await manager.existsBy(Project, { portfolioId, githubRepoId })) {
        throw new RepositoryAlreadyImportedException();
      }
      const plan = await this.findPlanWith(manager, userId);
      const { slug, publicId } = project;
      const taken = await manager.existsBy(Project, { portfolioId, slug });
      return this.insert(manager, plan, {
        ...project,
        slug: taken ? toDistinctSlug(slug, publicId) : slug,
        portfolioId,
        githubRepoId,
      });
    });
  }

  update(
    portfolioId: number,
    publicId: string,
    changes: ProjectChanges,
    assertAllowed: (current: Project) => void,
  ): Promise<Project> {
    return this.write(portfolioId, async (manager) => {
      const project = await this.findOwned(manager, portfolioId, publicId);
      assertAllowed(project);
      await manager.update(
        Project,
        project.id,
        changes as QueryDeepPartialEntity<Project>,
      );
      return manager.findOneByOrFail(Project, { id: project.id });
    });
  }

  reorder(portfolioId: number, publicIds: string[]): Promise<Project[]> {
    return this.write(portfolioId, async (manager) => {
      const projects = await manager.findBy(Project, { portfolioId });
      if (
        publicIds.length !== projects.length ||
        !projects.every(({ publicId }) => publicIds.includes(publicId))
      ) {
        throw new InvalidRequestException('Invalid field', 'projects');
      }
      for (const { id, publicId } of projects) {
        await manager.update(Project, id, {
          position: publicIds.indexOf(publicId),
        });
      }
      return manager.find(Project, { where: { portfolioId }, order: IN_ORDER });
    });
  }

  delete(portfolioId: number, publicId: string): Promise<void> {
    return this.write(portfolioId, async (manager) => {
      const { id } = await this.findOwned(manager, portfolioId, publicId);
      await manager.delete(Project, id);
    });
  }

  updateImage(
    portfolioId: number,
    publicId: string,
    change: (current: string | null) => string | null,
  ): Promise<string | null> {
    return this.write(portfolioId, async (manager) => {
      const { id, imageKey } = await this.findOwned(
        manager,
        portfolioId,
        publicId,
      );
      const next = change(imageKey);
      if (next !== imageKey) {
        await manager.update(Project, id, { imageKey: next });
      }
      return next;
    });
  }

  findPlanByCode(code: string): Promise<Plan> {
    return this.repository.manager.findOneByOrFail(Plan, { code });
  }

  findPlan(userId: number): Promise<Plan> {
    return this.findPlanWith(this.repository.manager, userId);
  }

  createWithBundle(
    portfolioId: number,
    project: NewProject,
    bundle: Bundle,
  ): Promise<Project> {
    return this.write(portfolioId, async (manager, { userId }) => {
      const plan = await this.findPlanWith(manager, userId);
      const others = await manager.findBy(Project, { portfolioId });
      this.assertBundleFits(plan, others, bundle);
      return this.insert(manager, plan, {
        ...project,
        portfolioId,
        bundleKey: bundle.key,
        bundleBytes: String(bundle.bytes),
      });
    });
  }

  replaceBundle(
    portfolioId: number,
    publicId: string,
    bundle: Bundle,
  ): Promise<ReplacedBundle> {
    return this.write(portfolioId, async (manager, { userId }) => {
      const plan = await this.findPlanWith(manager, userId);
      const { id, bundleKey } = await this.findOwned(
        manager,
        portfolioId,
        publicId,
      );
      const projects = await manager.findBy(Project, { portfolioId });
      const others = projects.filter((other) => other.id !== id);
      this.assertBundleFits(plan, others, bundle);
      await manager.update(Project, id, {
        bundleKey: bundle.key,
        bundleBytes: String(bundle.bytes),
      });
      return {
        project: await manager.findOneByOrFail(Project, { id }),
        previousKey: bundleKey,
      };
    });
  }

  removeBundle(
    portfolioId: number,
    publicId: string,
    sourceWithout: (current: Project) => ProjectSource,
  ): Promise<string | null> {
    return this.write(portfolioId, async (manager) => {
      const project = await this.findOwned(manager, portfolioId, publicId);
      if (project.bundleKey !== null) {
        await manager.update(Project, project.id, {
          source: sourceWithout(project),
          bundleKey: null,
          bundleBytes: '0',
        });
      }
      return project.bundleKey;
    });
  }

  private async findPlanWith(
    manager: EntityManager,
    userId: number,
  ): Promise<Plan> {
    const { plan } = await manager.findOneByOrFail(User, { id: userId });
    return manager.findOneByOrFail(Plan, { code: plan });
  }

  private async insert(
    manager: EntityManager,
    plan: Plan,
    project: NewProject &
      Pick<Project, 'portfolioId'> &
      Partial<Pick<Project, 'bundleKey' | 'bundleBytes' | 'githubRepoId'>>,
  ): Promise<Project> {
    const { portfolioId } = project;
    assertProjectPlace(plan, await manager.countBy(Project, { portfolioId }));
    const last = await manager.maximum(Project, 'position', { portfolioId });
    const { identifiers } = await manager.insert(Project, {
      ...project,
      position: last === null ? 0 : last + 1,
    });
    return manager.findOneByOrFail(Project, {
      id: identifiers[0].id as number,
    });
  }

  private assertBundleFits(
    plan: Plan,
    others: Project[],
    { bytes }: Bundle,
  ): void {
    if (bytes > Number(plan.maxBundleBytes)) {
      throw new BundleTooLargeException();
    }
    assertStorageFits(plan, others, bytes);
  }

  private async findOwned(
    manager: EntityManager,
    portfolioId: number,
    publicId: string,
  ): Promise<Project> {
    const project = await manager.findOneBy(Project, { portfolioId, publicId });
    if (!project) {
      throw new ProjectNotFoundException();
    }
    return project;
  }

  private async write<T>(
    portfolioId: number,
    operation: (manager: EntityManager, portfolio: Portfolio) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.repository.manager.transaction(
        'READ COMMITTED',
        async (manager) => {
          const portfolio = await manager.findOne(Portfolio, {
            where: { id: portfolioId },
            lock: { mode: 'pessimistic_write' },
          });
          if (!portfolio) {
            throw new PortfolioNotFoundException();
          }
          return operation(manager, portfolio);
        },
      );
    } catch (error) {
      if (isDuplicate(error, 'uq_projects_slug')) {
        throw new ProjectSlugTakenException();
      }
      if (isDuplicate(error, 'uq_projects_repo')) {
        throw new RepositoryAlreadyImportedException();
      }
      throw error;
    }
  }
}
