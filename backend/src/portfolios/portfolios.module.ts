import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { noStore } from '../auth/no-store.middleware.js';
import { TemplatesModule } from '../templates/templates.module.js';
import { Link } from './entities/link.entity.js';
import { PathStep } from './entities/path-step.entity.js';
import { Portfolio } from './entities/portfolio.entity.js';
import { Skill } from './entities/skill.entity.js';
import { TypeOrmPortfolioRepository } from './persistence/typeorm.portfolio.repository.js';
import { PortfoliosController } from './portfolios.controller.js';
import { ProfileController } from './profile.controller.js';
import { PortfoliosService } from './services/portfolios.service.js';
import { ProfileService } from './services/profile.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Portfolio, Link, PathStep, Skill]),
    TemplatesModule,
  ],
  controllers: [PortfoliosController, ProfileController],
  providers: [
    PortfoliosService,
    ProfileService,
    { provide: 'PortfoliosRepository', useClass: TypeOrmPortfolioRepository },
  ],
  exports: [PortfoliosService],
})
export class PortfoliosModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(noStore).forRoutes(PortfoliosController, ProfileController);
  }
}
