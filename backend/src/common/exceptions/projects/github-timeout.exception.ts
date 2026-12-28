import { ServiceUnavailableException } from '@nestjs/common';

export class GithubTimeoutException extends ServiceUnavailableException {
  constructor() {
    super('GitHub took too long to answer');
  }
}
