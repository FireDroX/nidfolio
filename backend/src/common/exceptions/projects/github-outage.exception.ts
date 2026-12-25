import { ServiceUnavailableException } from '@nestjs/common';

export class GithubOutageException extends ServiceUnavailableException {
  constructor() {
    super('GitHub is unavailable');
  }
}
