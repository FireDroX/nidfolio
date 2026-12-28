import { ServiceUnavailableException } from '@nestjs/common';

export class ChallengeUnavailableException extends ServiceUnavailableException {
  constructor() {
    super({
      message: 'Challenge verification unavailable',
      code: 'challenge_unavailable',
    });
  }
}
