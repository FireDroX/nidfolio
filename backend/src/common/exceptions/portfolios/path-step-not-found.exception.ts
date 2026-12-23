import { NotFoundException } from '@nestjs/common';

export class PathStepNotFoundException extends NotFoundException {
  constructor() {
    super('Path step not found');
  }
}
