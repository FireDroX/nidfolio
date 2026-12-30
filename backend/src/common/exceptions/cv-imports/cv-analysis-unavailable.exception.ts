import { ServiceUnavailableException } from '@nestjs/common';

export class CvAnalysisUnavailableException extends ServiceUnavailableException {
  constructor(readonly neurons: number) {
    super({
      message: 'CV analysis unavailable',
      code: 'cv_analysis_unavailable',
    });
  }
}
