import { InvalidRequestException } from '../validation/invalid-request.exception.js';

export class InvalidCvProjectException extends InvalidRequestException {
  constructor() {
    super('Invalid field', 'projects');
  }
}
