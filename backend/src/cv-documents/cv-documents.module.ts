import { Module } from '@nestjs/common';
import { TemplatesModule } from '../templates/templates.module.js';
import { CvGeneratorService } from './services/cv-generator.service.js';

@Module({
  imports: [TemplatesModule],
  providers: [CvGeneratorService],
  exports: [CvGeneratorService],
})
export class CvDocumentsModule {}
