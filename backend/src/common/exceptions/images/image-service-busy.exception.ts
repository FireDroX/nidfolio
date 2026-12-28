import { ServiceUnavailableException } from '@nestjs/common';

export class ImageServiceBusyException extends ServiceUnavailableException {
  constructor() {
    super('Too many images are being processed, try again in a moment');
  }
}
