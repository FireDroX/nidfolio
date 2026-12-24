import { errorReason } from '../../error-reason.js';

export class StorageCheckFailedException extends Error {
  constructor(failure: unknown) {
    super(`object storage check failed with ${errorReason(failure)}`);
    this.name = 'StorageCheckFailedException';
  }
}
