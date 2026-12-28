import { InvalidRequestException } from '../validation/invalid-request.exception.js';

export class InvalidLinkException extends InvalidRequestException {
  constructor() {
    super('Invalid link', 'links');
  }
}
