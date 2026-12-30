import { Module } from '@nestjs/common';
import { CvExtractionService } from './services/cv-extraction.service.js';
import { PdfTextReaderService } from './services/pdf-text-reader.service.js';

@Module({
  providers: [PdfTextReaderService, CvExtractionService],
  exports: [CvExtractionService],
})
export class CvImportsModule {}
