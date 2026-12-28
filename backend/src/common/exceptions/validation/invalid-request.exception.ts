import { BadRequestException } from '@nestjs/common';

export class InvalidRequestException extends BadRequestException {
  constructor(message: string, field?: string) {
    super({ message, field });
  }
}
