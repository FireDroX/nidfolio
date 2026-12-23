import type { Skill } from '../entities/skill.entity.js';

export type NewSkill = Pick<Skill, 'category' | 'name'>;

export type SkillChanges = Partial<NewSkill>;

export interface SkillRepository {
  findAll(portfolioId: number): Promise<Skill[]>;
  findOne(portfolioId: number, id: number): Promise<Skill | null>;
  create(portfolioId: number, skill: NewSkill): Promise<Skill>;
  update(
    portfolioId: number,
    id: number,
    changes: SkillChanges,
  ): Promise<Skill>;
  reorder(portfolioId: number, ids: number[]): Promise<Skill[]>;
  delete(portfolioId: number, id: number): Promise<void>;
}
