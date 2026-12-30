import { ServiceUnavailableException } from '@nestjs/common';

export class CvAnalysisRateLimitedException extends ServiceUnavailableException {
  constructor(readonly neurons: number) {
    super({
      message: 'CV analysis limit reached, try again later',
      code: 'cv_analysis_rate_limited',
    });
  }
}
