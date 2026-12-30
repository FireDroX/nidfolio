import { HttpException, HttpStatus } from '@nestjs/common';

export class TooManyRequestsException extends HttpException {
  constructor(
    response: string | Record<string, string> = 'Too many requests',
    readonly retryAfterSeconds?: number,
  ) {
    super(response, HttpStatus.TOO_MANY_REQUESTS);
  }
}
