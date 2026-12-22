import { InvalidRequestException } from '../validation/invalid-request.exception.js';

export class InvalidConfigException extends InvalidRequestException {
  constructor() {
    super('Invalid field', 'config');
  }
}
