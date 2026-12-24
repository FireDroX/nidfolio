import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { noStore } from '../auth/no-store.middleware.js';
import { TEMPLATES_ROOT } from '../common/paths.js';
import { Template } from './entities/template.entity.js';
import { TypeOrmTemplateRepository } from './persistence/typeorm.template.repository.js';
import { TemplateRegistryService } from './services/template-registry.service.js';
import { TemplatesService } from './services/templates.service.js';
import { TemplatesController } from './templates.controller.js';

@Module({
  imports: [TypeOrmModule.forFeature([Template])],
  controllers: [TemplatesController],
  providers: [
    TemplatesService,
    TemplateRegistryService,
    { provide: 'TemplatesRepository', useClass: TypeOrmTemplateRepository },
    { provide: 'TemplatesRoot', useValue: TEMPLATES_ROOT },
  ],
  exports: [TemplatesService, TemplateRegistryService, 'TemplatesRoot'],
})
export class TemplatesModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(noStore).forRoutes(TemplatesController);
  }
}
