import { Inject, Injectable, Logger } from '@nestjs/common';
import { errorReason } from '../../common/error-reason.js';
import { ErrorTrackerService } from '../../monitoring/services/error-tracker.service.js';
import type { StorageService } from '../../storage/services/storage.service.js';
import { withTimeLimit } from '../../storage/with-time-limit.js';
import type { AccountRepository } from '../persistence/account.repository.js';

@Injectable()
export class AccountDeletionService {
  private readonly logger = new Logger(AccountDeletionService.name);

  constructor(
    @Inject('AccountRepository')
    private readonly accounts: AccountRepository,
    @Inject('StorageService') private readonly storage: StorageService,
    private readonly tracker: ErrorTrackerService,
  ) {}

  async delete(userId: number, confirmation: string): Promise<void> {
    const portfolioId = await this.accounts.deleteConfirmed(
      userId,
      confirmation,
    );
    if (portfolioId !== null) {
      await this.deleteFiles(portfolioId);
    }
  }

  private async deleteFiles(portfolioId: number): Promise<void> {
    try {
      const keys = await withTimeLimit(
        this.storage.listKeys(`portfolios/${portfolioId}/`),
      );
      await withTimeLimit(this.storage.deleteMany(keys));
    } catch (error) {
      this.logger.error(
        `Files of a deleted account not removed: ${errorReason(error)}`,
      );
      this.tracker.captureUnexpected(error, 'DELETE /api/account');
    }
  }
}
