import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { noStore } from '../auth/no-store.middleware.js';
import { ImagesModule } from '../images/images.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { TemplatesModule } from '../templates/templates.module.js';
import { AvatarController } from './avatar.controller.js';
import { Link } from './entities/link.entity.js';
import { PathStep } from './entities/path-step.entity.js';
import { Portfolio } from './entities/portfolio.entity.js';
import { Skill } from './entities/skill.entity.js';
import { PathStepsController } from './path-steps.controller.js';
import { TypeOrmPathStepRepository } from './persistence/typeorm.path-step.repository.js';
import { TypeOrmPortfolioRepository } from './persistence/typeorm.portfolio.repository.js';
import { TypeOrmSkillRepository } from './persistence/typeorm.skill.repository.js';
import { PortfoliosController } from './portfolios.controller.js';
import { ProfileController } from './profile.controller.js';
import { AvatarsService } from './services/avatars.service.js';
import { PathStepsService } from './services/path-steps.service.js';
import { PortfoliosService } from './services/portfolios.service.js';
import { ProfileService } from './services/profile.service.js';
import { SkillsService } from './services/skills.service.js';
import { SkillsController } from './skills.controller.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Portfolio, Link, PathStep, Skill]),
    TemplatesModule,
    StorageModule,
    ImagesModule,
  ],
  controllers: [
    PortfoliosController,
    ProfileController,
    PathStepsController,
    SkillsController,
    AvatarController,
  ],
  providers: [
    PortfoliosService,
    ProfileService,
    PathStepsService,
    SkillsService,
    AvatarsService,
    { provide: 'PortfoliosRepository', useClass: TypeOrmPortfolioRepository },
    { provide: 'PathStepsRepository', useClass: TypeOrmPathStepRepository },
    { provide: 'SkillsRepository', useClass: TypeOrmSkillRepository },
  ],
  exports: [PortfoliosService],
})
export class PortfoliosModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(noStore)
      .forRoutes(
        PortfoliosController,
        ProfileController,
        PathStepsController,
        SkillsController,
        AvatarController,
      );
  }
}
