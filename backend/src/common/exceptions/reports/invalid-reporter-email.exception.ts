import { InvalidRequestException } from '../validation/invalid-request.exception.js';

export class InvalidReporterEmailException extends InvalidRequestException {
  constructor() {
    super('Invalid e-mail address', 'email');
  }
}
