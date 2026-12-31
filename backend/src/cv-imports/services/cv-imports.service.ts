import { Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { CvAnalysisRateLimitedException } from '../../common/exceptions/cv-imports/cv-analysis-rate-limited.exception.js';
import { CvAnalysisUnavailableException } from '../../common/exceptions/cv-imports/cv-analysis-unavailable.exception.js';
import { CvImportHourlyLimitException } from '../../common/exceptions/cv-imports/cv-import-hourly-limit.exception.js';
import { CvImportQuotaReachedException } from '../../common/exceptions/cv-imports/cv-import-quota-reached.exception.js';
import { CvImportsDisabledException } from '../../common/exceptions/cv-imports/cv-imports-disabled.exception.js';
import { OneAtATime } from '../../common/uploads/one-at-a-time.js';
import type { Origins } from '../../origins/origins.interface.js';
import {
  IMPORT_INTERVAL_MS,
  MAX_DAILY_CALLS,
  PROPOSAL_LIFETIME_MS,
} from '../cv-imports.constants.js';
import type { CvProposal } from '../cv-proposal.interface.js';
import type {
  CvImportAvailabilityResponseDto,
  CvImportProposalResponseDto,
  CvPendingProposalResponseDto,
} from '../dto/cv-import-response.dto.js';
import type {
  CvImportRepository,
  CvImportUsage,
} from '../persistence/cv-import.repository.js';
import { wholeSecond } from '../whole-second.js';
import { CvAnalysisService } from './cv-analysis.service.js';
import { CvExtractionService } from './cv-extraction.service.js';

function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

@Injectable()
export class CvImportsService {
  private readonly uploads = new OneAtATime();

  constructor(
    @Inject('CvImportsRepository')
    private readonly imports: CvImportRepository,
    @Inject('CvImportsClock') private readonly now: () => Date,
    @Inject('Origins') private readonly origins: Origins,
    private readonly extraction: CvExtractionService,
    private readonly analysis: CvAnalysisService,
  ) {}

  availability(): CvImportAvailabilityResponseDto {
    return { available: this.analysis.enabled, model: this.analysis.model };
  }

  async findProposal(userId: number): Promise<CvPendingProposalResponseDto> {
    const stored = await this.imports.find(userId);
    if (!stored?.proposal || !stored.expiresAt) {
      return { proposal: null, expiresAt: null };
    }
    const { proposal, expiresAt } = stored;
    return { proposal: expiresAt > this.now() ? proposal : null, expiresAt };
  }

  async propose(
    userId: number,
    request: Request,
  ): Promise<CvImportProposalResponseDto> {
    if (!this.analysis.enabled) {
      throw new CvImportsDisabledException();
    }
    return this.uploads.run(userId, async () => {
      const receivedAt = this.now();
      this.assertAllowed(
        await this.imports.findUsage(userId, utcDay(receivedAt)),
        receivedAt,
      );
      const { text, links } = await this.extraction.extract(request);
      const calledAt = this.now();
      const day = utcDay(calledAt);
      await this.imports.reserve({ userId, day, calledAt }, (usage) =>
        this.assertAllowed(usage, calledAt),
      );
      const proposal = await this.analyse(text, links, day);
      const expiresAt = wholeSecond(
        this.now().getTime() + PROPOSAL_LIFETIME_MS,
      );
      await this.imports.saveProposal(userId, proposal, expiresAt);
      return { proposal, expiresAt };
    });
  }

  private assertAllowed(
    { lastCallAt, callsOfTheDay }: CvImportUsage,
    now: Date,
  ): void {
    const waitMs = lastCallAt
      ? lastCallAt.getTime() + IMPORT_INTERVAL_MS - now.getTime()
      : 0;
    if (waitMs > 0) {
      throw new CvImportHourlyLimitException(Math.ceil(waitMs / 1000));
    }
    if (callsOfTheDay >= MAX_DAILY_CALLS) {
      throw new CvImportQuotaReachedException(this.origins.appName);
    }
  }

  private async analyse(
    text: string,
    links: string[],
    day: string,
  ): Promise<CvProposal> {
    try {
      const { proposal, neurons } = await this.analysis.analyse(text, links);
      await this.imports.addNeurons(day, neurons);
      return proposal;
    } catch (error) {
      if (
        error instanceof CvAnalysisRateLimitedException ||
        error instanceof CvAnalysisUnavailableException
      ) {
        await this.imports.addNeurons(day, error.neurons);
      }
      if (error instanceof CvAnalysisRateLimitedException) {
        throw new CvImportQuotaReachedException(this.origins.appName);
      }
      throw error;
    }
  }
}
