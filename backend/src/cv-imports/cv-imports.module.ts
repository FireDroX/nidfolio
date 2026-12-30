import { Module } from '@nestjs/common';
import { CvAnalysisService } from './services/cv-analysis.service.js';
import { WorkersAiService } from './services/workers-ai.service.js';

@Module({
  providers: [WorkersAiService, CvAnalysisService],
  exports: [CvAnalysisService],
})
export class CvImportsModule {}
