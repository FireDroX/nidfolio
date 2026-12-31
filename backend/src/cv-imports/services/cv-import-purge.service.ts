import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { errorReason } from '../../common/error-reason.js';
import { ErrorTrackerService } from '../../monitoring/services/error-tracker.service.js';
import { IMPORT_INTERVAL_MS } from '../cv-imports.constants.js';
import type { CvImportVersionRepository } from '../persistence/cv-import-version.repository.js';
import type { CvImportRepository } from '../persistence/cv-import.repository.js';

export const FIRST_PURGE_DELAY_MS = 10 * 60 * 1000;
export const PURGE_INTERVAL_MS = 60 * 60 * 1000;

@Injectable()
export class CvImportPurgeService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(CvImportPurgeService.name);
  private running: Promise<void> | null = null;
  private timer?: NodeJS.Timeout;

  constructor(
    @Inject('CvImportsRepository')
    private readonly imports: CvImportRepository,
    @Inject('CvImportVersionsRepository')
    private readonly versions: CvImportVersionRepository,
    @Inject('CvImportsClock') private readonly now: () => Date,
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
      const now = this.now();
      const deleted = await this.imports.deleteStale(
        new Date(now.getTime() - IMPORT_INTERVAL_MS),
        now,
      );
      const expired = await this.versions.deleteExpired(now);
      this.logger.log(
        `CV proposal purge: ${deleted} imports deleted, ${expired} previous versions deleted`,
      );
    } catch (error) {
      this.logger.error(`CV proposal purge failed: ${errorReason(error)}`);
      this.tracker.captureUnexpected(error, 'job cv-import-purge');
    }
  }
}
