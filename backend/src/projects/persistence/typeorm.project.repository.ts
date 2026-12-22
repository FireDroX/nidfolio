import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  EntityManager,
  QueryDeepPartialEntity,
  QueryFailedError,
  Repository,
} from 'typeorm';
import { PortfolioNotFoundException } from '../../common/exceptions/portfolios/portfolio-not-found.exception.js';
import { ProjectLimitReachedException } from '../../common/exceptions/projects/project-limit-reached.exception.js';
import { ProjectNotFoundException } from '../../common/exceptions/projects/project-not-found.exception.js';
import { ProjectSlugTakenException } from '../../common/exceptions/projects/project-slug-taken.exception.js';
import { InvalidRequestException } from '../../common/exceptions/validation/invalid-request.exception.js';
import { Plan } from '../../plans/entities/plan.entity.js';
import { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import { User } from '../../users/entities/user.entity.js';
import { Project } from '../entities/project.entity.js';
import {
  NewProject,
  ProjectChanges,
  ProjectRepository,
} from './project.repository.js';

const IN_ORDER = { position: 'ASC', id: 'ASC' } as const;

function isSlugTaken(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }
  const { code, message } = error.driverError as Error & { code?: string };
  return code === 'ER_DUP_ENTRY' && message.includes('uq_projects_slug');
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

  findPublishedByPublicId(publicId: string): Promise<Project | null> {
    return this.repository.findOneBy({
      publicId,
      published: true,
      portfolio: { status: 'published' },
    });
  }

  findAll(portfolioId: number): Promise<Project[]> {
    return this.repository.find({ where: { portfolioId }, order: IN_ORDER });
  }

  findOne(portfolioId: number, publicId: string): Promise<Project | null> {
    return this.repository.findOneBy({ portfolioId, publicId });
  }

  create(portfolioId: number, project: NewProject): Promise<Project> {
    return this.write(portfolioId, async (manager, { userId }) => {
      const { plan } = await manager.findOneByOrFail(User, { id: userId });
      const { maxProjects } = await manager.findOneByOrFail(Plan, {
        code: plan,
      });
      const count = await manager.countBy(Project, { portfolioId });
      if (maxProjects !== null && count >= maxProjects) {
        throw new ProjectLimitReachedException();
      }
      const last = await manager.maximum(Project, 'position', { portfolioId });
      const { identifiers } = await manager.insert(Project, {
        ...project,
        portfolioId,
        position: last === null ? 0 : last + 1,
      });
      return manager.findOneByOrFail(Project, {
        id: identifiers[0].id as number,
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
      if (isSlugTaken(error)) {
        throw new ProjectSlugTakenException();
      }
      throw error;
    }
  }
}
