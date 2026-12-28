import { ServiceUnavailableException } from '@nestjs/common';

export class GithubRateLimitedException extends ServiceUnavailableException {
  constructor() {
    super('GitHub rate limit reached, try again later');
  }
}
