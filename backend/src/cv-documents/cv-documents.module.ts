import { Module } from '@nestjs/common';
import { CvGeneratorService } from './services/cv-generator.service.js';

@Module({
  providers: [CvGeneratorService],
  exports: [CvGeneratorService],
})
export class CvDocumentsModule {}
