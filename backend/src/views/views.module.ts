import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { noStore } from '../auth/no-store.middleware.js';
import { DailyView } from '../portfolios/entities/daily-view.entity.js';
import { PortfoliosModule } from '../portfolios/portfolios.module.js';
import { TypeOrmViewRepository } from './persistence/typeorm.view.repository.js';
import { PortfolioViewsController } from './portfolio-views.controller.js';
import { ViewsService } from './services/views.service.js';
import { SiteViewsController } from './site-views.controller.js';

@Module({
  imports: [TypeOrmModule.forFeature([DailyView]), PortfoliosModule],
  controllers: [SiteViewsController, PortfolioViewsController],
  providers: [
    ViewsService,
    { provide: 'ViewsRepository', useClass: TypeOrmViewRepository },
  ],
})
export class ViewsModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(noStore)
      .forRoutes(SiteViewsController, PortfolioViewsController);
  }
}
