import { InvalidRequestException } from '../validation/invalid-request.exception.js';

export class BlankDisplayNameException extends InvalidRequestException {
  constructor() {
    super('Display name is required', 'displayName');
  }
}
