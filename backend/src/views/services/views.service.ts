import { Inject, Injectable, Logger } from '@nestjs/common';
import { errorReason } from '../../common/error-reason.js';
import { ErrorTrackerService } from '../../monitoring/services/error-tracker.service.js';
import { PortfoliosService } from '../../portfolios/services/portfolios.service.js';
import { findUsernameProblem } from '../../portfolios/username-rules.js';
import type { RecentViewsResponseDto } from '../dto/recent-views-response.dto.js';
import type { ViewRepository } from '../persistence/view.repository.js';

export const VIEWS_PERIOD_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

function utcDay(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

@Injectable()
export class ViewsService {
  private readonly logger = new Logger(ViewsService.name);

  constructor(
    @Inject('ViewsRepository') private readonly views: ViewRepository,
    private readonly portfolios: PortfoliosService,
    private readonly tracker: ErrorTrackerService,
  ) {}

  async record(username: string): Promise<void> {
    if (findUsernameProblem(username) !== null) {
      return;
    }
    try {
      await this.views.record(username, utcDay(Date.now()));
    } catch (error) {
      this.logger.error(`A view could not be recorded: ${errorReason(error)}`);
      this.tracker.captureUnexpected(error, 'POST views');
    }
  }

  async countRecent(userId: number): Promise<RecentViewsResponseDto> {
    const { id } = await this.portfolios.getOwn(userId);
    const firstDay = utcDay(Date.now() - (VIEWS_PERIOD_DAYS - 1) * DAY_MS);
    const total = await this.views.sumSince(id, firstDay);
    return { days: VIEWS_PERIOD_DAYS, total };
  }
}
