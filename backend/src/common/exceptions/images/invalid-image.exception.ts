import { BadRequestException } from '@nestjs/common';

export class InvalidImageException extends BadRequestException {
  constructor() {
    super({
      message: 'The file is not a readable JPEG, PNG, WebP or GIF image',
      field: 'file',
    });
  }
}
