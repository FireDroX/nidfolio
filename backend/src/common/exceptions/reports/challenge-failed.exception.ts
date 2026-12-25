import { BadRequestException } from '@nestjs/common';

export class ChallengeFailedException extends BadRequestException {
  constructor() {
    super({ message: 'Challenge failed', code: 'challenge_failed' });
  }
}
