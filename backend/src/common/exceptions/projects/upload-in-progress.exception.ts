import { ConflictException } from '@nestjs/common';

export class UploadInProgressException extends ConflictException {
  constructor() {
    super('An upload is already in progress');
  }
}
