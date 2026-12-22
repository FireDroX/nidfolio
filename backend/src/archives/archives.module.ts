import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module.js';
import { ArchivesService } from './services/archives.service.js';

@Module({
  imports: [StorageModule],
  providers: [ArchivesService],
  exports: [ArchivesService],
})
export class ArchivesModule {}
