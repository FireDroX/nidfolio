import { ConflictException } from '@nestjs/common';

export class NoGithubAccountException extends ConflictException {
  constructor() {
    super('No GitHub account linked');
  }
}
