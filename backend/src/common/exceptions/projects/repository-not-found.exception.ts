import { NotFoundException } from '@nestjs/common';

export class RepositoryNotFoundException extends NotFoundException {
  constructor() {
    super('Repository not found');
  }
}
