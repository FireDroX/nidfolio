import type { DataSource } from 'typeorm';
import { openTestDatabase } from './support/test-database.js';

type ColumnRow = { tableName: string; columnName: string };

function groupByTable(rows: ColumnRow[]): Record<string, string[]> {
  const tables: Record<string, string[]> = {};
  for (const { tableName, columnName } of rows) {
    (tables[tableName] ??= []).push(columnName);
  }
  for (const columns of Object.values(tables)) {
    columns.sort();
  }
  return tables;
}

describe('entities', () => {
  let database: DataSource;

  beforeAll(async () => {
    database = await openTestDatabase();
  });

  afterAll(() => database.destroy());

  it('map every table and column created by the migrations', async () => {
    const rows: ColumnRow[] = await database.query(
      "SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME <> 'migrations'",
    );
    const mapped = database.entityMetadatas.flatMap(({ tableName, columns }) =>
      columns.map(({ databaseName }) => ({
        tableName,
        columnName: databaseName,
      })),
    );
    expect(groupByTable(mapped)).toEqual(groupByTable(rows));
  });
});
