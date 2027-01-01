import { ServiceUnavailableException } from '@nestjs/common';

export class CvGenerationBusyException extends ServiceUnavailableException {
  constructor() {
    super('Too many CVs are being generated, try again in a moment');
  }
}
