import { BadRequestException } from '@nestjs/common';

export class InvalidBundleException extends BadRequestException {
  constructor(message: string) {
    super({ message, field: 'file' });
  }
}
