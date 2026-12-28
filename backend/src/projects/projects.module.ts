import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ArchivesModule } from '../archives/archives.module.js';
import { noStore } from '../auth/no-store.middleware.js';
import { ImagesModule } from '../images/images.module.js';
import { Plan } from '../plans/entities/plan.entity.js';
import { PortfoliosModule } from '../portfolios/portfolios.module.js';
import { PreviewsModule } from '../previews/previews.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { Project } from './entities/project.entity.js';
import { GithubImportsController } from './github-imports.controller.js';
import { TypeOrmProjectRepository } from './persistence/typeorm.project.repository.js';
import { ProjectBundlesController } from './project-bundles.controller.js';
import { ProjectFilesController } from './project-files.controller.js';
import { ProjectImagesController } from './project-images.controller.js';
import { ProjectsController } from './projects.controller.js';
import { GithubImportsService } from './services/github-imports.service.js';
import { OwnedProjectsService } from './services/owned-projects.service.js';
import { ProjectBundlesService } from './services/project-bundles.service.js';
import { ProjectImagesService } from './services/project-images.service.js';
import { ProjectShimService } from './services/project-shim.service.js';
import { ProjectsService } from './services/projects.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Project, Plan]),
    PortfoliosModule,
    PreviewsModule,
    StorageModule,
    ArchivesModule,
    ImagesModule,
  ],
  controllers: [
    ProjectFilesController,
    GithubImportsController,
    ProjectsController,
    ProjectBundlesController,
    ProjectImagesController,
  ],
  providers: [
    ProjectsService,
    OwnedProjectsService,
    ProjectBundlesService,
    ProjectImagesService,
    ProjectShimService,
    GithubImportsService,
    { provide: 'ProjectsRepository', useClass: TypeOrmProjectRepository },
  ],
  exports: [ProjectsService],
})
export class ProjectsModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(noStore)
      .forRoutes(
        GithubImportsController,
        ProjectsController,
        ProjectBundlesController,
        ProjectImagesController,
      );
  }
}
