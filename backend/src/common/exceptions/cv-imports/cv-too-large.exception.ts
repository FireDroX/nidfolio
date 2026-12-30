import { PayloadTooLargeException } from '@nestjs/common';

export class CvTooLargeException extends PayloadTooLargeException {
  constructor() {
    super({
      message: 'The PDF is over the 5 MB limit',
      field: 'file',
      code: 'cv_too_large',
    });
  }
}
