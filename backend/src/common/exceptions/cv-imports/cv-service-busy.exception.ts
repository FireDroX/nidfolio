import { ServiceUnavailableException } from '@nestjs/common';

export class CvServiceBusyException extends ServiceUnavailableException {
  constructor() {
    super('Too many CVs are being read, try again in a moment');
  }
}
