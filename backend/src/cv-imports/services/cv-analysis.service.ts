import { Injectable, Logger } from '@nestjs/common';
import { CvAnalysisUnavailableException } from '../../common/exceptions/cv-imports/cv-analysis-unavailable.exception.js';
import { toMessages } from '../cv-prompt.js';
import type { CvProposal } from '../cv-proposal.interface.js';
import { readProposal } from '../cv-proposal.js';
import { WorkersAiService } from './workers-ai.service.js';

@Injectable()
export class CvAnalysisService {
  private readonly logger = new Logger(CvAnalysisService.name);

  constructor(private readonly workersAi: WorkersAiService) {}

  get enabled(): boolean {
    return this.workersAi.enabled;
  }

  get model(): string | null {
    return this.workersAi.model;
  }

  async analyse(
    text: string,
    links: string[],
  ): Promise<{ proposal: CvProposal; neurons: number }> {
    const { answer, neurons } = await this.workersAi.ask(toMessages(text));
    const proposal = readProposal(answer, text, links);
    if (proposal === null) {
      this.logger.error('CV analysis failed: unusable answer');
      throw new CvAnalysisUnavailableException(neurons);
    }
    return { proposal, neurons };
  }
}
