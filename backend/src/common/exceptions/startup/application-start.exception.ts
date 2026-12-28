import { errorReason } from '../../error-reason.js';
import { StorageCheckFailedException } from '../storage/storage-check-failed.exception.js';

export class ApplicationStartException extends Error {
  constructor(failure: unknown) {
    const reason =
      failure instanceof StorageCheckFailedException
        ? failure.message
        : errorReason(failure);
    super(`Application failed to start: ${reason}`);
    this.name = 'ApplicationStartException';
  }
}
