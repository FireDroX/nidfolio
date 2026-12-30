import { Module } from '@nestjs/common';
import { CvAnalysisService } from './services/cv-analysis.service.js';
import { CvExtractionService } from './services/cv-extraction.service.js';
import { PdfTextReaderService } from './services/pdf-text-reader.service.js';
import { WorkersAiService } from './services/workers-ai.service.js';

@Module({
  providers: [
    PdfTextReaderService,
    CvExtractionService,
    WorkersAiService,
    CvAnalysisService,
  ],
  exports: [CvExtractionService, CvAnalysisService],
})
export class CvImportsModule {}
