import type { Link } from '../entities/link.entity.js';
import type { PathStep } from '../entities/path-step.entity.js';
import type { Portfolio } from '../entities/portfolio.entity.js';
import type { Skill } from '../entities/skill.entity.js';

export interface PortfolioContent {
  links: Link[];
  pathSteps: PathStep[];
  skills: Skill[];
}

export interface PortfolioRepository {
  findPublishedByUsername(username: string): Promise<Portfolio | null>;
  findContent(portfolioId: number): Promise<PortfolioContent>;
}
