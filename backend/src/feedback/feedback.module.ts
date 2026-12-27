import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { noStore } from '../auth/no-store.middleware.js';
import { FeedbackMessage } from './entities/feedback-message.entity.js';
import { FeedbackController } from './feedback.controller.js';
import { TypeOrmFeedbackRepository } from './persistence/typeorm.feedback.repository.js';
import { FeedbackService } from './services/feedback.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([FeedbackMessage])],
  controllers: [FeedbackController],
  providers: [
    FeedbackService,
    { provide: 'FeedbackRepository', useClass: TypeOrmFeedbackRepository },
  ],
  exports: [FeedbackService],
})
export class FeedbackModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(noStore).forRoutes(FeedbackController);
  }
}
