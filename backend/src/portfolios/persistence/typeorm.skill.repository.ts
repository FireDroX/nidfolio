import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, QueryFailedError, Repository } from 'typeorm';
import { LimitReachedException } from '../../common/exceptions/portfolios/limit-reached.exception.js';
import { SkillNotFoundException } from '../../common/exceptions/portfolios/skill-not-found.exception.js';
import { SkillTakenException } from '../../common/exceptions/portfolios/skill-taken.exception.js';
import { Skill } from '../entities/skill.entity.js';
import { SKILLS_MAX_COUNT } from '../path.constants.js';
import {
  IN_ORDER,
  reorderItems,
  withLockedPortfolio,
} from './portfolio-items.js';
import { NewSkill, SkillChanges, SkillRepository } from './skill.repository.js';

function isSkillTaken(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }
  const { code, message } = error.driverError as Error & { code?: string };
  return code === 'ER_DUP_ENTRY' && message.includes('uq_skills_name');
}

@Injectable()
export class TypeOrmSkillRepository implements SkillRepository {
  constructor(
    @InjectRepository(Skill)
    private readonly repository: Repository<Skill>,
  ) {}

  findAll(portfolioId: number): Promise<Skill[]> {
    return this.repository.find({ where: { portfolioId }, order: IN_ORDER });
  }

  findOne(portfolioId: number, id: number): Promise<Skill | null> {
    return this.repository.findOneBy({ portfolioId, id });
  }

  create(portfolioId: number, skill: NewSkill): Promise<Skill> {
    return this.write(portfolioId, async (manager) => {
      const count = await manager.countBy(Skill, { portfolioId });
      if (count >= SKILLS_MAX_COUNT) {
        throw new LimitReachedException('skills', SKILLS_MAX_COUNT);
      }
      const last = await manager.maximum(Skill, 'position', { portfolioId });
      const { identifiers } = await manager.insert(Skill, {
        ...skill,
        portfolioId,
        position: last === null ? 0 : last + 1,
      });
      return manager.findOneByOrFail(Skill, {
        id: identifiers[0].id as number,
      });
    });
  }

  update(
    portfolioId: number,
    id: number,
    changes: SkillChanges,
  ): Promise<Skill> {
    return this.write(portfolioId, async (manager) => {
      const skill = await this.findOwned(manager, portfolioId, id);
      await manager.update(Skill, skill.id, changes);
      return manager.findOneByOrFail(Skill, { id: skill.id });
    });
  }

  reorder(portfolioId: number, ids: number[]): Promise<Skill[]> {
    return this.write(portfolioId, (manager) =>
      reorderItems(manager, Skill, portfolioId, ids, 'skills'),
    );
  }

  delete(portfolioId: number, id: number): Promise<void> {
    return this.write(portfolioId, async (manager) => {
      const skill = await this.findOwned(manager, portfolioId, id);
      await manager.delete(Skill, skill.id);
    });
  }

  private async findOwned(
    manager: EntityManager,
    portfolioId: number,
    id: number,
  ): Promise<Skill> {
    const skill = await manager.findOneBy(Skill, { portfolioId, id });
    if (!skill) {
      throw new SkillNotFoundException();
    }
    return skill;
  }

  private async write<T>(
    portfolioId: number,
    work: (manager: EntityManager) => Promise<T>,
  ): Promise<T> {
    try {
      return await withLockedPortfolio(
        this.repository.manager,
        portfolioId,
        work,
      );
    } catch (error) {
      if (isSkillTaken(error)) {
        throw new SkillTakenException();
      }
      throw error;
    }
  }
}
