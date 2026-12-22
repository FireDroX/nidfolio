import { ConflictException } from '@nestjs/common';

export class ProjectLimitReachedException extends ConflictException {
  constructor() {
    super('Project limit reached');
  }
}
