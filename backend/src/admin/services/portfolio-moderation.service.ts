import { Injectable, Logger } from '@nestjs/common';
import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import { PortfoliosService } from '../../portfolios/services/portfolios.service.js';
import { PreviewsService } from '../../previews/services/previews.service.js';

@Injectable()
export class PortfolioModerationService {
  private readonly logger = new Logger(PortfolioModerationService.name);

  constructor(
    private readonly portfolios: PortfoliosService,
    private readonly previews: PreviewsService,
  ) {}

  async suspend(
    portfolioId: number,
    adminId: number,
    reason: string,
  ): Promise<Portfolio> {
    const { portfolio, changed } = await this.portfolios.suspend(
      portfolioId,
      adminId,
      reason,
    );
    this.previews.revoke(portfolio.userId);
    if (changed) {
      this.journal('Portfolio suspended', adminId, portfolioId, reason);
    }
    return portfolio;
  }

  async lift(portfolioId: number, adminId: number): Promise<Portfolio> {
    const { portfolio, changed, previousReason } =
      await this.portfolios.liftSuspension(portfolioId);
    if (changed) {
      this.journal(
        'Portfolio suspension lifted',
        adminId,
        portfolioId,
        previousReason,
      );
    }
    return portfolio;
  }

  private journal(
    action: string,
    adminId: number,
    portfolioId: number,
    reason: string | null,
  ): void {
    this.logger.log(
      `${action}: administrator ${adminId}, portfolio ${portfolioId}, date ${new Date().toISOString()}, reason ${JSON.stringify(reason)}`,
    );
  }
}
