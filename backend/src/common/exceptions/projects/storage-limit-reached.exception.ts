import { ConflictException } from '@nestjs/common';

export class StorageLimitReachedException extends ConflictException {
  constructor() {
    super('Storage limit reached');
  }
}
