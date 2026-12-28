import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { noStore } from '../auth/no-store.middleware.js';
import { SessionGuard } from '../common/guards/session.guard.js';
import { FeedbackModule } from '../feedback/feedback.module.js';
import { PortfoliosModule } from '../portfolios/portfolios.module.js';
import { PreviewsModule } from '../previews/previews.module.js';
import { ReportsModule } from '../reports/reports.module.js';
import { User } from '../users/entities/user.entity.js';
import { AdminFeedbackController } from './admin-feedback.controller.js';
import { AdminMilestonesController } from './admin-milestones.controller.js';
import { AdminPortfoliosController } from './admin-portfolios.controller.js';
import { AdminReportsController } from './admin-reports.controller.js';
import { TypeOrmMilestoneRepository } from './persistence/typeorm.milestone.repository.js';
import { MilestonesService } from './services/milestones.service.js';
import { PortfolioModerationService } from './services/portfolio-moderation.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([User]),
    PortfoliosModule,
    PreviewsModule,
    ReportsModule,
    FeedbackModule,
  ],
  controllers: [
    AdminReportsController,
    AdminPortfoliosController,
    AdminMilestonesController,
    AdminFeedbackController,
  ],
  providers: [
    SessionGuard,
    PortfolioModerationService,
    MilestonesService,
    { provide: 'MilestonesRepository', useClass: TypeOrmMilestoneRepository },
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
        AdminFeedbackController,
      );
  }
}
