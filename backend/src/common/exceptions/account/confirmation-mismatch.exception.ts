import { InvalidRequestException } from '../validation/invalid-request.exception.js';

export class ConfirmationMismatchException extends InvalidRequestException {
  constructor() {
    super('Confirmation does not match', 'confirmation');
  }
}
