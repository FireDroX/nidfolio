import { ConflictException } from '@nestjs/common';

export class UploadInProgressException extends ConflictException {
  constructor() {
    super({
      message: 'An upload is already in progress',
      code: 'upload_in_progress',
    });
  }
}
