import { ServiceUnavailableException } from '@nestjs/common';

export class UploadExpiredException extends ServiceUnavailableException {
  constructor() {
    super('The upload took too long, send it again');
  }
}
