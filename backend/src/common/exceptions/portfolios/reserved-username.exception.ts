import { InvalidRequestException } from '../validation/invalid-request.exception.js';

export class ReservedUsernameException extends InvalidRequestException {
  constructor() {
    super('Reserved username', 'username');
  }
}
