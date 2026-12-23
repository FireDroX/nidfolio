import { InvalidRequestException } from '../validation/invalid-request.exception.js';

export class LimitReachedException extends InvalidRequestException {
  constructor(items: string, max: number, field?: string) {
    super(`Too many ${items}: ${max} at most`, field);
  }
}
