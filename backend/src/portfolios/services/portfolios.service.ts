import { Inject, Injectable } from '@nestjs/common';
import { PortfolioNotFoundException } from '../../common/exceptions/portfolios/portfolio-not-found.exception.js';
import {
  RESERVED_USERNAMES,
  USERNAME_PATTERN,
} from '../../common/variables.global.js';
import type { Portfolio } from '../entities/portfolio.entity.js';
import type {
  PortfolioContent,
  PortfolioRepository,
} from '../persistence/portfolio.repository.js';

@Injectable()
export class PortfoliosService {
  constructor(
    @Inject('PortfoliosRepository')
    private readonly portfolios: PortfolioRepository,
  ) {}

  async getPublished(username: string): Promise<Portfolio> {
    const isValid =
      USERNAME_PATTERN.test(username) && !RESERVED_USERNAMES.has(username);
    const portfolio = isValid
      ? await this.portfolios.findPublishedByUsername(username)
      : null;
    if (portfolio === null) {
      throw new PortfolioNotFoundException();
    }
    return portfolio;
  }

  getContent(portfolioId: number): Promise<PortfolioContent> {
    return this.portfolios.findContent(portfolioId);
  }
}
