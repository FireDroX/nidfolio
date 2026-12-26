import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
  Inject,
} from '@nestjs/common';
import type { Response } from 'express';
import { TooManyRequestsException } from '../../common/exceptions/rate-limits/too-many-requests.exception.js';
import type { Origins } from '../../origins/origins.interface.js';
import { loginErrorUrl } from '../login-error-url.js';

@Catch(TooManyRequestsException)
export class SignInRateLimitFilter implements ExceptionFilter {
  constructor(@Inject('Origins') private readonly origins: Origins) {}

  catch(_exception: TooManyRequestsException, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    response.removeHeader('Retry-After');
    response.redirect(
      HttpStatus.FOUND,
      loginErrorUrl(this.origins.app, 'rate_limited'),
    );
  }
}
