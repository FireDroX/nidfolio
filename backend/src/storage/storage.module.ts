import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MinioStorageService } from './services/minio.storage.service.js';
import { StoredFileResponder } from './services/stored-file.responder.js';
import {
  createStorageClient,
  readStorageSettings,
  StorageSettings,
} from './storage.client.js';

@Module({
  providers: [
    {
      provide: 'StorageSettings',
      inject: [ConfigService],
      useFactory: (config: ConfigService): StorageSettings =>
        readStorageSettings((key) => config.get<string>(key)),
    },
    {
      provide: 'StorageClient',
      inject: ['StorageSettings'],
      useFactory: createStorageClient,
    },
    {
      provide: 'StorageBucket',
      inject: ['StorageSettings'],
      useFactory: (settings: StorageSettings): string => settings.bucket,
    },
    { provide: 'StorageService', useClass: MinioStorageService },
    StoredFileResponder,
  ],
  exports: ['StorageService', StoredFileResponder],
})
export class StorageModule {}
