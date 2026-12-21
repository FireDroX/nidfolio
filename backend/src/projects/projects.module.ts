import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Project } from './entities/project.entity.js';
import { TypeOrmProjectRepository } from './persistence/typeorm.project.repository.js';
import { ProjectsService } from './services/projects.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Project])],
  providers: [
    ProjectsService,
    { provide: 'ProjectsRepository', useClass: TypeOrmProjectRepository },
  ],
  exports: [ProjectsService],
})
export class ProjectsModule {}
