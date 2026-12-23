import { errorReason } from '../../error-reason.js';

export class DatabaseMigrationException extends Error {
  constructor(failure: unknown) {
    const { message } = (failure ?? {}) as { message?: string };
    super(
      `Database migration failed, refusing to start: ${message || errorReason(failure)}`,
    );
    this.name = 'DatabaseMigrationException';
  }
}
