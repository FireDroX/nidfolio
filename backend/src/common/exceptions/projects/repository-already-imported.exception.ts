import { ConflictException } from '@nestjs/common';

export class RepositoryAlreadyImportedException extends ConflictException {
  constructor() {
    super('Repository already imported');
  }
}
