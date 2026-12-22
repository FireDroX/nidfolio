import { Inject, Injectable } from '@nestjs/common';
import { InvalidUsernameException } from '../../common/exceptions/portfolios/invalid-username.exception.js';
import { PortfolioNotFoundException } from '../../common/exceptions/portfolios/portfolio-not-found.exception.js';
import { ReservedUsernameException } from '../../common/exceptions/portfolios/reserved-username.exception.js';
import { TemplatesService } from '../../templates/services/templates.service.js';
import type { User } from '../../users/entities/user.entity.js';
import type { UsernameStatus } from '../dto/username-availability-response.dto.js';
import type { Portfolio } from '../entities/portfolio.entity.js';
import type {
  PortfolioContent,
  PortfolioRepository,
} from '../persistence/portfolio.repository.js';
import { findUsernameProblem } from '../username-rules.js';

const NEW_PORTFOLIO = {
  status: 'draft',
  defaultLocale: 'fr',
  headline: { fr: 'Bienvenue sur mon portfolio' },
  config: { version: 1 },
} as const;

@Injectable()
export class PortfoliosService {
  constructor(
    @Inject('PortfoliosRepository')
    private readonly portfolios: PortfolioRepository,
    private readonly templates: TemplatesService,
  ) {}

  async getPublished(username: string): Promise<Portfolio> {
    const portfolio =
      findUsernameProblem(username) === null
        ? await this.portfolios.findPublishedByUsername(username)
        : null;
    if (portfolio === null) {
      throw new PortfolioNotFoundException();
    }
    return portfolio;
  }

  async getUsernameStatus(username: string): Promise<UsernameStatus> {
    const problem = findUsernameProblem(username);
    if (problem !== null) {
      return problem;
    }
    return (await this.portfolios.usernameExists(username))
      ? 'taken'
      : 'available';
  }

  findOwn(userId: number): Promise<Portfolio | null> {
    return this.portfolios.findByUserId(userId);
  }

  async getOwn(userId: number): Promise<Portfolio> {
    const portfolio = await this.portfolios.findByUserId(userId);
    if (portfolio === null) {
      throw new PortfolioNotFoundException();
    }
    return portfolio;
  }

  async create(
    { id, plan }: User,
    username: string,
    templateSlug: string,
  ): Promise<Portfolio> {
    const problem = findUsernameProblem(username);
    if (problem === 'invalid') {
      throw new InvalidUsernameException();
    }
    if (problem === 'reserved') {
      throw new ReservedUsernameException();
    }
    const template = await this.templates.getUsable(templateSlug, plan);
    await this.portfolios.create({
      ...NEW_PORTFOLIO,
      userId: id,
      username,
      displayName: username,
      templateId: template.id,
    });
    return this.getOwn(id);
  }

  getContent(portfolioId: number): Promise<PortfolioContent> {
    return this.portfolios.findContent(portfolioId);
  }
}
