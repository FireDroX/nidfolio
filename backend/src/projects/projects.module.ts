import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StorageModule } from '../storage/storage.module.js';
import { Project } from './entities/project.entity.js';
import { TypeOrmProjectRepository } from './persistence/typeorm.project.repository.js';
import { ProjectFilesController } from './project-files.controller.js';
import { ProjectsService } from './services/projects.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Project]), StorageModule],
  controllers: [ProjectFilesController],
  providers: [
    ProjectsService,
    { provide: 'ProjectsRepository', useClass: TypeOrmProjectRepository },
  ],
  exports: [ProjectsService],
})
export class ProjectsModule {}
