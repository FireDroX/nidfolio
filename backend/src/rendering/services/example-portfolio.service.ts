import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { errorReason } from '../../common/error-reason.js';
import { PortfolioNotFoundException } from '../../common/exceptions/portfolios/portfolio-not-found.exception.js';
import { ErrorTrackerService } from '../../monitoring/services/error-tracker.service.js';
import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import { PortfoliosService } from '../../portfolios/services/portfolios.service.js';

@Injectable()
export class ExamplePortfolioService {
  private readonly logger = new Logger(ExamplePortfolioService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly portfolios: PortfoliosService,
    private readonly tracker: ErrorTrackerService,
  ) {}

  find(): Promise<Portfolio | null> {
    return this.read((portfolio) => Promise.resolve(portfolio));
  }

  async read<T>(
    load: (portfolio: Portfolio) => Promise<T | null>,
  ): Promise<T | null> {
    const username = this.config.get<string>('EXAMPLE_PORTFOLIO')?.trim();
    if (!username) {
      return null;
    }
    try {
      return await load(await this.portfolios.getPublished(username));
    } catch (error) {
      if (!(error instanceof PortfolioNotFoundException)) {
        this.logger.error(
          `The example portfolio could not be loaded: ${errorReason(error)}`,
        );
        this.tracker.captureUnexpected(error, 'GET /_site');
      }
      return null;
    }
  }
}
