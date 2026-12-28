import type { PathStep } from '../entities/path-step.entity.js';
import type { Portfolio } from '../entities/portfolio.entity.js';

export type NewPathStep = Pick<
  PathStep,
  'kind' | 'title' | 'place' | 'startedOn' | 'endedOn' | 'description' | 'stack'
>;

export type PathStepChanges = Partial<NewPathStep>;

export interface PathStepRepository {
  findAll(portfolioId: number): Promise<PathStep[]>;
  findOne(portfolioId: number, id: number): Promise<PathStep | null>;
  create(portfolioId: number, step: NewPathStep): Promise<PathStep>;
  update(
    portfolioId: number,
    id: number,
    change: (step: PathStep, portfolio: Portfolio) => PathStepChanges,
  ): Promise<PathStep>;
  reorder(portfolioId: number, ids: number[]): Promise<PathStep[]>;
  delete(portfolioId: number, id: number): Promise<void>;
}
