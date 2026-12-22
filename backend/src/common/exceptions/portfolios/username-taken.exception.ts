import { ConflictException } from '@nestjs/common';

export class UsernameTakenException extends ConflictException {
  constructor() {
    super({ message: 'Username already taken', field: 'username' });
  }
}
