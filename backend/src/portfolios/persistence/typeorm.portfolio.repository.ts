import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Link } from '../entities/link.entity.js';
import { PathStep } from '../entities/path-step.entity.js';
import { Portfolio } from '../entities/portfolio.entity.js';
import { Skill } from '../entities/skill.entity.js';
import {
  PortfolioContent,
  PortfolioRepository,
} from './portfolio.repository.js';

@Injectable()
export class TypeOrmPortfolioRepository implements PortfolioRepository {
  constructor(
    @InjectRepository(Portfolio)
    private readonly portfolios: Repository<Portfolio>,
    @InjectRepository(Link) private readonly links: Repository<Link>,
    @InjectRepository(PathStep)
    private readonly pathSteps: Repository<PathStep>,
    @InjectRepository(Skill) private readonly skills: Repository<Skill>,
  ) {}

  findPublishedByUsername(username: string): Promise<Portfolio | null> {
    return this.portfolios.findOne({
      where: { username, status: 'published' },
      relations: { template: true },
    });
  }

  async findContent(portfolioId: number): Promise<PortfolioContent> {
    const inOrder = {
      where: { portfolioId },
      order: { position: 'ASC', id: 'ASC' },
    } as const;
    const [links, pathSteps, skills] = await Promise.all([
      this.links.find(inOrder),
      this.pathSteps.find(inOrder),
      this.skills.find(inOrder),
    ]);
    return { links, pathSteps, skills };
  }
}
