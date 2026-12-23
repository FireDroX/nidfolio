import { Inject, Injectable } from '@nestjs/common';
import { SkillNotFoundException } from '../../common/exceptions/portfolios/skill-not-found.exception.js';
import type { CreateSkillDto } from '../dto/create-skill.dto.js';
import type { UpdateSkillDto } from '../dto/update-skill.dto.js';
import type { Skill } from '../entities/skill.entity.js';
import { parseItemId } from '../item-id.js';
import type {
  SkillChanges,
  SkillRepository,
} from '../persistence/skill.repository.js';

function readId(id: string): number {
  const itemId = parseItemId(id);
  if (itemId === null) {
    throw new SkillNotFoundException();
  }
  return itemId;
}

@Injectable()
export class SkillsService {
  constructor(
    @Inject('SkillsRepository')
    private readonly skills: SkillRepository,
  ) {}

  list(portfolioId: number): Promise<Skill[]> {
    return this.skills.findAll(portfolioId);
  }

  async get(portfolioId: number, id: string): Promise<Skill> {
    const skill = await this.skills.findOne(portfolioId, readId(id));
    if (skill === null) {
      throw new SkillNotFoundException();
    }
    return skill;
  }

  create(
    portfolioId: number,
    { category, name }: CreateSkillDto,
  ): Promise<Skill> {
    return this.skills.create(portfolioId, {
      category: category.trim(),
      name: name.trim(),
    });
  }

  async update(
    portfolioId: number,
    id: string,
    { category, name }: UpdateSkillDto,
  ): Promise<Skill> {
    const changes: SkillChanges = {
      ...(category !== undefined && { category: category.trim() }),
      ...(name !== undefined && { name: name.trim() }),
    };
    return this.skills.update(portfolioId, readId(id), changes);
  }

  reorder(portfolioId: number, ids: number[]): Promise<Skill[]> {
    return this.skills.reorder(portfolioId, ids);
  }

  async delete(portfolioId: number, id: string): Promise<void> {
    await this.skills.delete(portfolioId, readId(id));
  }
}
