import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import { Project } from '../../projects/entities/project.entity.js';
import { StorageModule } from '../storage.module.js';
import { StorageIdentity } from './entities/storage-identity.entity.js';
import { TypeOrmStorageReferenceRepository } from './persistence/typeorm.storage-reference.repository.js';
import { StorageCleanupService } from './services/storage-cleanup.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Portfolio, Project, StorageIdentity]),
    StorageModule,
  ],
  providers: [
    StorageCleanupService,
    {
      provide: 'StorageReferenceRepository',
      useClass: TypeOrmStorageReferenceRepository,
    },
    { provide: 'StorageCleanupClock', useValue: () => new Date() },
  ],
})
export class StorageCleanupModule {}
