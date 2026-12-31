import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { noStore } from '../auth/no-store.middleware.js';
import { CvImportsController } from './cv-imports.controller.js';
import { CvImportDay } from './entities/cv-import-day.entity.js';
import { CvImportVersion } from './entities/cv-import-version.entity.js';
import { CvImport } from './entities/cv-import.entity.js';
import { TypeOrmCvImportVersionRepository } from './persistence/typeorm.cv-import-version.repository.js';
import { TypeOrmCvImportRepository } from './persistence/typeorm.cv-import.repository.js';
import { CvAnalysisService } from './services/cv-analysis.service.js';
import { CvExtractionService } from './services/cv-extraction.service.js';
import { CvImportPurgeService } from './services/cv-import-purge.service.js';
import { CvImportVersionsService } from './services/cv-import-versions.service.js';
import { CvImportsService } from './services/cv-imports.service.js';
import { PdfTextReaderService } from './services/pdf-text-reader.service.js';
import { WorkersAiService } from './services/workers-ai.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([CvImport, CvImportDay, CvImportVersion])],
  controllers: [CvImportsController],
  providers: [
    PdfTextReaderService,
    CvExtractionService,
    WorkersAiService,
    CvAnalysisService,
    CvImportsService,
    CvImportVersionsService,
    CvImportPurgeService,
    { provide: 'CvImportsRepository', useClass: TypeOrmCvImportRepository },
    {
      provide: 'CvImportVersionsRepository',
      useClass: TypeOrmCvImportVersionRepository,
    },
    { provide: 'CvImportsClock', useValue: () => new Date() },
  ],
  exports: [CvExtractionService, CvAnalysisService, CvImportVersionsService],
})
export class CvImportsModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(noStore).forRoutes(CvImportsController);
  }
}
