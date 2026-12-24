import { Module } from '@nestjs/common';
import { ImageEncoderService } from './services/image-encoder.service.js';

@Module({
  providers: [ImageEncoderService],
  exports: [ImageEncoderService],
})
export class ImagesModule {}
