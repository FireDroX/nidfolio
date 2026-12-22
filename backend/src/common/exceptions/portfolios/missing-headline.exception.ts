import { InvalidRequestException } from '../validation/invalid-request.exception.js';

export class MissingHeadlineException extends InvalidRequestException {
  constructor() {
    super('Headline is required in the default language', 'headline');
  }
}
