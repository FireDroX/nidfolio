import { InvalidRequestException } from '../validation/invalid-request.exception.js';

export class NothingToImportException extends InvalidRequestException {
  constructor() {
    super('Nothing to import');
  }
}
