import { InvalidRequestException } from '../validation/invalid-request.exception.js';

export class InvalidPathDateException extends InvalidRequestException {
  constructor(field: 'startedOn' | 'endedOn') {
    super('Invalid date', field);
  }
}
