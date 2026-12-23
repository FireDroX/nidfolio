import type { DataSource } from 'typeorm';
import { DatabaseMigrationException } from '../common/exceptions/database/database-migration.exception.js';
import { runMigrations } from './run-migrations.js';

type Step = 'initialize' | 'runMigrations' | 'destroy';

function fakeDataSource(failures: Partial<Record<Step, unknown>> = {}) {
  const calls: Step[] = [];
  const step = (name: Step) => () => {
    calls.push(name);
    return name in failures
      ? Promise.reject(failures[name] as Error)
      : Promise.resolve();
  };
  const dataSource = {
    options: { password: 'db-password-from-a-vault' },
    initialize: step('initialize'),
    runMigrations: step('runMigrations'),
    destroy: step('destroy'),
  } as unknown as DataSource;
  return { calls, dataSource };
}

async function failureOf(dataSource: DataSource): Promise<Error> {
  try {
    await runMigrations(dataSource);
  } catch (error) {
    expect(error).toBeInstanceOf(DatabaseMigrationException);
    return error as Error;
  }
  throw new Error('the migrations did not fail');
}

describe('runMigrations', () => {
  it('runs the pending migrations then closes the data source', async () => {
    const { calls, dataSource } = fakeDataSource();
    await runMigrations(dataSource);
    expect(calls).toEqual(['initialize', 'runMigrations', 'destroy']);
  });

  it.each<Step>(['initialize', 'runMigrations'])(
    'reports the message of the driver when %s fails',
    async (failing) => {
      const { dataSource } = fakeDataSource({
        [failing]: new Error("Table 'users' already exists"),
      });
      expect((await failureOf(dataSource)).message).toBe(
        "Database migration failed, refusing to start: Table 'users' already exists",
      );
    },
  );

  it('reports the code of an error without a message', async () => {
    const refused = Object.assign(new AggregateError([], ''), {
      code: 'ECONNREFUSED',
    });
    const { dataSource } = fakeDataSource({ initialize: refused });
    expect((await failureOf(dataSource)).message).toBe(
      'Database migration failed, refusing to start: ECONNREFUSED',
    );
  });

  it('keeps the query, its parameters and the connection options out', async () => {
    const failed = Object.assign(new Error('Duplicate entry'), {
      query: 'INSERT INTO secrets VALUES (?)',
      parameters: ['parameter-from-a-vault'],
    });
    const { dataSource } = fakeDataSource({ runMigrations: failed });
    const error = await failureOf(dataSource);
    const printed = JSON.stringify(error, Object.getOwnPropertyNames(error));
    expect(printed).toContain('Duplicate entry');
    expect(printed).not.toMatch(/from-a-vault|INSERT INTO/);
  });
});
