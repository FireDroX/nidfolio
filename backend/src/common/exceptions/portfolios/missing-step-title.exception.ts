import { InvalidRequestException } from '../validation/invalid-request.exception.js';

export class MissingStepTitleException extends InvalidRequestException {
  constructor() {
    super('Title is required in the default language', 'title');
  }
}
