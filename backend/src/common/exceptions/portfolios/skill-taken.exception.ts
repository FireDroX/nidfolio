import { ConflictException } from '@nestjs/common';

export class SkillTakenException extends ConflictException {
  constructor() {
    super({ message: 'Skill already in this category', field: 'name' });
  }
}
