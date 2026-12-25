import { NotFoundException } from '@nestjs/common';

export class ProjectImageNotFoundException extends NotFoundException {
  constructor() {
    super('Project image not found');
  }
}
