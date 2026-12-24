import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { noStore } from '../auth/no-store.middleware.js';
import { SessionGuard } from '../common/guards/session.guard.js';
import { PortfoliosModule } from '../portfolios/portfolios.module.js';
import { PreviewsModule } from '../previews/previews.module.js';
import { ReportsModule } from '../reports/reports.module.js';
import { AdminPortfoliosController } from './admin-portfolios.controller.js';
import { AdminReportsController } from './admin-reports.controller.js';
import { PortfolioModerationService } from './services/portfolio-moderation.service.js';

@Module({
  imports: [PortfoliosModule, PreviewsModule, ReportsModule],
  controllers: [AdminReportsController, AdminPortfoliosController],
  providers: [SessionGuard, PortfolioModerationService],
})
export class AdminModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(noStore)
      .forRoutes(AdminReportsController, AdminPortfoliosController);
  }
}
