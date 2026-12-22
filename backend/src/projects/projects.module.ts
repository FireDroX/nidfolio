import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { noStore } from '../auth/no-store.middleware.js';
import { Plan } from '../plans/entities/plan.entity.js';
import { PortfoliosModule } from '../portfolios/portfolios.module.js';
import { PreviewsModule } from '../previews/previews.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { Project } from './entities/project.entity.js';
import { TypeOrmProjectRepository } from './persistence/typeorm.project.repository.js';
import { ProjectFilesController } from './project-files.controller.js';
import { ProjectsController } from './projects.controller.js';
import { OwnedProjectsService } from './services/owned-projects.service.js';
import { ProjectsService } from './services/projects.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Project, Plan]),
    PortfoliosModule,
    PreviewsModule,
    StorageModule,
  ],
  controllers: [ProjectFilesController, ProjectsController],
  providers: [
    ProjectsService,
    OwnedProjectsService,
    { provide: 'ProjectsRepository', useClass: TypeOrmProjectRepository },
  ],
  exports: [ProjectsService],
})
export class ProjectsModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(noStore).forRoutes(ProjectsController);
  }
}
