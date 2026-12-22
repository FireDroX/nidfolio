import { InvalidRequestException } from '../validation/invalid-request.exception.js';

export class InvalidContactEmailException extends InvalidRequestException {
  constructor() {
    super('Invalid e-mail address', 'contactEmail');
  }
}
