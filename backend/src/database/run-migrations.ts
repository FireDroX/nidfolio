import type { DataSource, Logger } from 'typeorm';
import { DatabaseMigrationException } from '../common/exceptions/database/database-migration.exception.js';

const ignore = (): void => {};

const SILENT_LOGGER: Logger = {
  logQuery: ignore,
  logQueryError: ignore,
  logQuerySlow: ignore,
  logSchemaBuild: ignore,
  logMigration: ignore,
  log: ignore,
};

export async function runMigrations(dataSource: DataSource): Promise<void> {
  let failing: string | undefined;
  try {
    dataSource.setOptions({ logger: SILENT_LOGGER });
    await dataSource.initialize();
    for (const migration of dataSource.migrations) {
      const up = migration.up.bind(migration);
      migration.up = async (queryRunner) => {
        try {
          await up(queryRunner);
        } catch (error) {
          failing = migration.name || migration.constructor.name;
          throw error;
        }
      };
    }
    await dataSource.runMigrations();
    await dataSource.destroy();
  } catch (error) {
    throw new DatabaseMigrationException(error, failing);
  }
}
