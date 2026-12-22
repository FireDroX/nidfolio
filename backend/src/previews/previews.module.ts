import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { noStore } from '../auth/no-store.middleware.js';
import { PortfoliosModule } from '../portfolios/portfolios.module.js';
import { PreviewsController } from './previews.controller.js';
import { PreviewStore } from './services/preview-store.service.js';
import { PreviewsService } from './services/previews.service.js';

@Module({
  imports: [PortfoliosModule],
  controllers: [PreviewsController],
  providers: [PreviewStore, PreviewsService],
  exports: [PreviewStore, PreviewsService],
})
export class PreviewsModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(noStore).forRoutes(PreviewsController);
  }
}
