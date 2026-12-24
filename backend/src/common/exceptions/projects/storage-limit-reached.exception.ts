import { ConflictException } from '@nestjs/common';

export class StorageLimitReachedException extends ConflictException {
  constructor() {
    super({
      message: 'Storage limit reached',
      code: 'storage_limit_reached',
    });
  }
}
