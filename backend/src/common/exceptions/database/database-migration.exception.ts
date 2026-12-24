import { errorReason } from '../../error-reason.js';

export class DatabaseMigrationException extends Error {
  constructor(failure: unknown, migration?: string) {
    const reason = errorReason(failure);
    super(
      `Database migration failed, refusing to start: ${
        migration === undefined ? reason : `${migration} failed with ${reason}`
      }`,
    );
    this.name = 'DatabaseMigrationException';
  }
}
