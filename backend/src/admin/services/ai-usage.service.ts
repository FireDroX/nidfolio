import { Inject, Injectable } from '@nestjs/common';
import { MAX_DAILY_CALLS } from '../../cv-imports/cv-imports.constants.js';
import { CvAnalysisService } from '../../cv-imports/services/cv-analysis.service.js';
import type { AiUsageResponseDto } from '../dto/ai-usage-response.dto.js';
import type { AiUsageRepository } from '../persistence/ai-usage.repository.js';

export const MAX_DAILY_NEURONS = 10_000;

@Injectable()
export class AiUsageService {
  constructor(
    @Inject('AiUsageRepository')
    private readonly usage: AiUsageRepository,
    private readonly analysis: CvAnalysisService,
  ) {}

  async getToday(): Promise<AiUsageResponseDto> {
    if (!this.analysis.enabled) {
      return { usage: null };
    }
    const day = new Date().toISOString().slice(0, 10);
    const { imports, neurons } = await this.usage.findDay(day);
    return {
      usage: {
        imports,
        maxImports: MAX_DAILY_CALLS,
        neurons: Math.round(neurons),
        maxNeurons: MAX_DAILY_NEURONS,
      },
    };
  }
}
