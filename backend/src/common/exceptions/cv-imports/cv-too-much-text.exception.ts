import { BadRequestException } from '@nestjs/common';

export class CvTooMuchTextException extends BadRequestException {
  constructor() {
    super({
      message: 'The PDF holds too much text for a CV',
      field: 'file',
      code: 'cv_too_much_text',
    });
  }
}
