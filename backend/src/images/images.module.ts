import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module.js';
import { ImageEncoderService } from './services/image-encoder.service.js';
import { ShareImageEncoderService } from './services/share-image-encoder.service.js';
import { StoredImagesService } from './services/stored-images.service.js';
import { TextOutlinerService } from './services/text-outliner.service.js';

@Module({
  imports: [StorageModule],
  providers: [
    ImageEncoderService,
    ShareImageEncoderService,
    StoredImagesService,
    TextOutlinerService,
  ],
  exports: [
    ImageEncoderService,
    ShareImageEncoderService,
    StoredImagesService,
    TextOutlinerService,
  ],
})
export class ImagesModule {}
