import { PayloadTooLargeException } from '@nestjs/common';

export class ImageTooLargeException extends PayloadTooLargeException {
  constructor() {
    super({ message: 'The image is too large', field: 'file' });
  }
}
