import { PayloadTooLargeException } from '@nestjs/common';

export class BundleTooLargeException extends PayloadTooLargeException {
  constructor(message = 'The archive is too large') {
    super({ message, field: 'file' });
  }
}
