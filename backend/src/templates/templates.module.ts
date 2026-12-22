import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { noStore } from '../auth/no-store.middleware.js';
import { Template } from './entities/template.entity.js';
import { TypeOrmTemplateRepository } from './persistence/typeorm.template.repository.js';
import { TemplatesService } from './services/templates.service.js';
import { TemplatesController } from './templates.controller.js';

@Module({
  imports: [TypeOrmModule.forFeature([Template])],
  controllers: [TemplatesController],
  providers: [
    TemplatesService,
    { provide: 'TemplatesRepository', useClass: TypeOrmTemplateRepository },
  ],
  exports: [TemplatesService],
})
export class TemplatesModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(noStore).forRoutes(TemplatesController);
  }
}
