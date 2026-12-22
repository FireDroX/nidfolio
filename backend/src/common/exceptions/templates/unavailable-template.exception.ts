import { InvalidRequestException } from '../validation/invalid-request.exception.js';

export class UnavailableTemplateException extends InvalidRequestException {
  constructor() {
    super('Template not available', 'template');
  }
}
