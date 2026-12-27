import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { errorReason } from '../../common/error-reason.js';
import { ErrorTrackerService } from '../../monitoring/services/error-tracker.service.js';
import type { ReportRepository } from '../persistence/report.repository.js';

export const FIRST_PURGE_DELAY_MS = 10 * 60 * 1000;
export const PURGE_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const REPORT_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

@Injectable()
export class ReportPurgeService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(ReportPurgeService.name);
  private running: Promise<void> | null = null;
  private timer?: NodeJS.Timeout;

  constructor(
    @Inject('ReportsRepository')
    private readonly reports: ReportRepository,
    @Inject('ReportPurgeClock') private readonly now: () => Date,
    private readonly tracker: ErrorTrackerService,
  ) {}

  onApplicationBootstrap(): void {
    this.timer = setTimeout(() => {
      this.timer = setInterval(
        () => void this.run(),
        PURGE_INTERVAL_MS,
      ).unref();
      void this.run();
    }, FIRST_PURGE_DELAY_MS).unref();
  }

  async onModuleDestroy(): Promise<void> {
    clearTimeout(this.timer);
    await this.running;
  }

  run(): Promise<void> {
    this.running ??= this.purge().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async purge(): Promise<void> {
    try {
      const deleted = await this.reports.deleteResolvedBefore(
        new Date(this.now().getTime() - REPORT_RETENTION_MS),
      );
      this.logger.log(`Report purge: ${deleted} reports deleted`);
    } catch (error) {
      this.logger.error(`Report purge failed: ${errorReason(error)}`);
      this.tracker.captureUnexpected(error, 'job report-purge');
    }
  }
}
