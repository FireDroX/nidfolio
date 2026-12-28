import { ConflictException } from '@nestjs/common';

export class ExportInProgressException extends ConflictException {
  constructor() {
    super('An export is already in progress');
  }
}
