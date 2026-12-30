import { BadRequestException } from '@nestjs/common';

export class UnreadableCvException extends BadRequestException {
  constructor() {
    super({
      message:
        'This PDF has no readable text. Export your CV from your word processor, then try again',
      field: 'file',
      code: 'unreadable_cv',
    });
  }
}
