import { BadRequestException } from '@nestjs/common';

export class CvTooManyPagesException extends BadRequestException {
  constructor() {
    super({
      message: 'The PDF has more than 10 pages',
      field: 'file',
      code: 'cv_too_many_pages',
    });
  }
}
