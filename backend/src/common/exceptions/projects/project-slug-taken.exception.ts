import { ConflictException } from '@nestjs/common';

export class ProjectSlugTakenException extends ConflictException {
  constructor() {
    super({ message: 'Slug already used', field: 'slug' });
  }
}
