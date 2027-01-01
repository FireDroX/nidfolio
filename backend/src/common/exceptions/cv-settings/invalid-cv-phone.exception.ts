import { InvalidRequestException } from '../validation/invalid-request.exception.js';

export class InvalidCvPhoneException extends InvalidRequestException {
  constructor() {
    super('Invalid field', 'phone');
  }
}
