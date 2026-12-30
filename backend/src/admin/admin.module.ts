import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { noStore } from '../auth/no-store.middleware.js';
import { SessionGuard } from '../common/guards/session.guard.js';
import { CvImportsModule } from '../cv-imports/cv-imports.module.js';
import { CvImportDay } from '../cv-imports/entities/cv-import-day.entity.js';
import { FeedbackModule } from '../feedback/feedback.module.js';
import { PortfoliosModule } from '../portfolios/portfolios.module.js';
import { PreviewsModule } from '../previews/previews.module.js';
import { ReportsModule } from '../reports/reports.module.js';
import { User } from '../users/entities/user.entity.js';
import { AdminAiUsageController } from './admin-ai-usage.controller.js';
import { AdminFeedbackController } from './admin-feedback.controller.js';
import { AdminMilestonesController } from './admin-milestones.controller.js';
import { AdminPortfoliosController } from './admin-portfolios.controller.js';
import { AdminReportsController } from './admin-reports.controller.js';
import { TypeOrmAiUsageRepository } from './persistence/typeorm.ai-usage.repository.js';
import { TypeOrmMilestoneRepository } from './persistence/typeorm.milestone.repository.js';
import { AiUsageService } from './services/ai-usage.service.js';
import { MilestonesService } from './services/milestones.service.js';
import { PortfolioModerationService } from './services/portfolio-moderation.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, CvImportDay]),
    PortfoliosModule,
    PreviewsModule,
    ReportsModule,
    FeedbackModule,
    CvImportsModule,
  ],
  controllers: [
    AdminReportsController,
    AdminPortfoliosController,
    AdminMilestonesController,
    AdminAiUsageController,
    AdminFeedbackController,
  ],
  providers: [
    SessionGuard,
    PortfolioModerationService,
    MilestonesService,
    { provide: 'MilestonesRepository', useClass: TypeOrmMilestoneRepository },
    AiUsageService,
    { provide: 'AiUsageRepository', useClass: TypeOrmAiUsageRepository },
  ],
})
export class AdminModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(noStore)
      .forRoutes(
        AdminReportsController,
        AdminPortfoliosController,
        AdminMilestonesController,
        AdminAiUsageController,
        AdminFeedbackController,
      );
  }
}
