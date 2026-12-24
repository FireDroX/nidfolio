import { Module } from '@nestjs/common';
import { ImageEncoderService } from './services/image-encoder.service.js';
import { ShareImageEncoderService } from './services/share-image-encoder.service.js';
import { TextOutlinerService } from './services/text-outliner.service.js';

@Module({
  providers: [
    ImageEncoderService,
    ShareImageEncoderService,
    TextOutlinerService,
  ],
  exports: [ImageEncoderService, ShareImageEncoderService, TextOutlinerService],
})
export class ImagesModule {}
