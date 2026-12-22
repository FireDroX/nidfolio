import { InvalidRequestException } from '../validation/invalid-request.exception.js';

export class InvalidAvailabilityDateException extends InvalidRequestException {
  constructor() {
    super('Invalid date', 'availableFrom');
  }
}
