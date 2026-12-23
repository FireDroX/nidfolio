import type { DataSource } from 'typeorm';
import { DatabaseMigrationException } from '../common/exceptions/database/database-migration.exception.js';

export async function runMigrations(dataSource: DataSource): Promise<void> {
  try {
    await dataSource.initialize();
    await dataSource.runMigrations();
    await dataSource.destroy();
  } catch (error) {
    throw new DatabaseMigrationException(error);
  }
}
