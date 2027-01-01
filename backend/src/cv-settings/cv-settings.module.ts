import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { noStore } from '../auth/no-store.middleware.js';
import { CvDocumentsModule } from '../cv-documents/cv-documents.module.js';
import { Portfolio } from '../portfolios/entities/portfolio.entity.js';
import { PortfoliosModule } from '../portfolios/portfolios.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { CvSettingsController } from './cv-settings.controller.js';
import { TypeOrmCvSettingsRepository } from './persistence/typeorm.cv-settings.repository.js';
import { CvSettingsService } from './services/cv-settings.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Portfolio]),
    CvDocumentsModule,
    PortfoliosModule,
    ProjectsModule,
  ],
  controllers: [CvSettingsController],
  providers: [
    CvSettingsService,
    { provide: 'CvSettingsRepository', useClass: TypeOrmCvSettingsRepository },
  ],
  exports: [CvSettingsService],
})
export class CvSettingsModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(noStore).forRoutes(CvSettingsController);
  }
}
