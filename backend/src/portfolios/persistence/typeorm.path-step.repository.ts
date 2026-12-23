import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, QueryDeepPartialEntity, Repository } from 'typeorm';
import { LimitReachedException } from '../../common/exceptions/portfolios/limit-reached.exception.js';
import { PathStepNotFoundException } from '../../common/exceptions/portfolios/path-step-not-found.exception.js';
import { PathStep } from '../entities/path-step.entity.js';
import type { Portfolio } from '../entities/portfolio.entity.js';
import { PATH_STEPS_MAX_COUNT } from '../path.constants.js';
import {
  NewPathStep,
  PathStepChanges,
  PathStepRepository,
} from './path-step.repository.js';
import {
  IN_ORDER,
  reorderItems,
  withLockedPortfolio,
} from './portfolio-items.js';

@Injectable()
export class TypeOrmPathStepRepository implements PathStepRepository {
  constructor(
    @InjectRepository(PathStep)
    private readonly repository: Repository<PathStep>,
  ) {}

  findAll(portfolioId: number): Promise<PathStep[]> {
    return this.repository.find({ where: { portfolioId }, order: IN_ORDER });
  }

  findOne(portfolioId: number, id: number): Promise<PathStep | null> {
    return this.repository.findOneBy({ portfolioId, id });
  }

  create(portfolioId: number, step: NewPathStep): Promise<PathStep> {
    return this.write(portfolioId, async (manager) => {
      const count = await manager.countBy(PathStep, { portfolioId });
      if (count >= PATH_STEPS_MAX_COUNT) {
        throw new LimitReachedException('path steps', PATH_STEPS_MAX_COUNT);
      }
      const last = await manager.maximum(PathStep, 'position', { portfolioId });
      const { identifiers } = await manager.insert(PathStep, {
        ...step,
        portfolioId,
        position: last === null ? 0 : last + 1,
      });
      return manager.findOneByOrFail(PathStep, {
        id: identifiers[0].id as number,
      });
    });
  }

  update(
    portfolioId: number,
    id: number,
    change: (step: PathStep, portfolio: Portfolio) => PathStepChanges,
  ): Promise<PathStep> {
    return this.write(portfolioId, async (manager, portfolio) => {
      const step = await this.findOwned(manager, portfolioId, id);
      await manager.update(
        PathStep,
        step.id,
        change(step, portfolio) as QueryDeepPartialEntity<PathStep>,
      );
      return manager.findOneByOrFail(PathStep, { id: step.id });
    });
  }

  reorder(portfolioId: number, ids: number[]): Promise<PathStep[]> {
    return this.write(portfolioId, (manager) =>
      reorderItems(manager, PathStep, portfolioId, ids, 'pathSteps'),
    );
  }

  delete(portfolioId: number, id: number): Promise<void> {
    return this.write(portfolioId, async (manager) => {
      const step = await this.findOwned(manager, portfolioId, id);
      await manager.delete(PathStep, step.id);
    });
  }

  private async findOwned(
    manager: EntityManager,
    portfolioId: number,
    id: number,
  ): Promise<PathStep> {
    const step = await manager.findOneBy(PathStep, { portfolioId, id });
    if (!step) {
      throw new PathStepNotFoundException();
    }
    return step;
  }

  private write<T>(
    portfolioId: number,
    work: (manager: EntityManager, portfolio: Portfolio) => Promise<T>,
  ): Promise<T> {
    return withLockedPortfolio(this.repository.manager, portfolioId, work);
  }
}
