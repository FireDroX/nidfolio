import { ServiceUnavailableException } from '@nestjs/common';

export class UploadExpiredException extends ServiceUnavailableException {
  constructor() {
    super({
      message: 'The upload took too long, send it again',
      code: 'upload_expired',
    });
  }
}
