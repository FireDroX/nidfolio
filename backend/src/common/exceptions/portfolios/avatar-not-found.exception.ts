import { NotFoundException } from '@nestjs/common';

export class AvatarNotFoundException extends NotFoundException {
  constructor() {
    super('Avatar not found');
  }
}
