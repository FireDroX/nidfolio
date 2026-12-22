import { InvalidRequestException } from '../validation/invalid-request.exception.js';

export class InvalidUsernameException extends InvalidRequestException {
  constructor() {
    super('Invalid username', 'username');
  }
}
