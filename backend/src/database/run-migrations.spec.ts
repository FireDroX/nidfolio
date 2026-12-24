import type { DataSource, Logger, MigrationInterface } from 'typeorm';
import { DatabaseMigrationException } from '../common/exceptions/database/database-migration.exception.js';
import { runMigrations } from './run-migrations.js';

type Step = 'initialize' | 'runMigrations' | 'destroy';

const PREFIX = 'Database migration failed, refusing to start: ';

function fakeDataSource(
  failures: Partial<Record<Step, unknown>> = {},
  migrations: MigrationInterface[] = [],
) {
  const calls: Step[] = [];
  const options: { password: string; logger?: Logger } = {
    password: 'db-password-from-a-vault',
  };
  const step = (name: Step) => () => {
    calls.push(name);
    return name in failures
      ? Promise.reject(failures[name] as Error)
      : Promise.resolve();
  };
  const dataSource = {
    options,
    migrations,
    setOptions: (added: { logger?: Logger }) => Object.assign(options, added),
    initialize: step('initialize'),
    runMigrations: async () => {
      await step('runMigrations')();
      for (const migration of migrations) {
        await migration.up({} as never);
      }
    },
    destroy: step('destroy'),
  } as unknown as DataSource;
  return { calls, dataSource, options };
}

function migration(name: string, failure?: unknown): MigrationInterface {
  return {
    name,
    up: () =>
      failure === undefined
        ? Promise.resolve()
        : Promise.reject(failure as Error),
    down: () => Promise.resolve(),
  };
}

function driverError(code: string): Error {
  return Object.assign(new Error("Duplicate entry 'someone@example.com'"), {
    code,
    query: 'INSERT INTO secrets VALUES (?)',
    parameters: ['parameter-from-a-vault'],
  });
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
    const { calls, dataSource } = fakeDataSource({}, [migration('First1')]);
    await runMigrations(dataSource);
    expect(calls).toEqual(['initialize', 'runMigrations', 'destroy']);
  });

  it('names the failing migration and the error code only', async () => {
    const { dataSource } = fakeDataSource({}, [
      migration('First1'),
      migration('Second2', driverError('ER_DUP_ENTRY')),
      migration('Third3'),
    ]);
    const error = await failureOf(dataSource);
    expect(error.message).toBe(`${PREFIX}Second2 failed with ER_DUP_ENTRY`);
    const printed = JSON.stringify(error, Object.getOwnPropertyNames(error));
    expect(printed).not.toMatch(/someone@|Duplicate|from-a-vault|INSERT INTO/);
  });

  it('falls back to the class name of a migration without a name', async () => {
    class Unnamed3 implements MigrationInterface {
      up(): Promise<void> {
        return Promise.reject(driverError('ER_PARSE_ERROR'));
      }

      down(): Promise<void> {
        return Promise.resolve();
      }
    }
    const { dataSource } = fakeDataSource({}, [new Unnamed3()]);
    expect((await failureOf(dataSource)).message).toBe(
      `${PREFIX}Unnamed3 failed with ER_PARSE_ERROR`,
    );
  });

  it('names no migration when the failure is outside one', async () => {
    const { dataSource } = fakeDataSource(
      { destroy: driverError('PROTOCOL_CONNECTION_LOST') },
      [migration('First1')],
    );
    expect((await failureOf(dataSource)).message).toBe(
      `${PREFIX}PROTOCOL_CONNECTION_LOST`,
    );
  });

  it.each([
    ['a refused login', driverError('ER_ACCESS_DENIED_ERROR')],
    [
      'an aggregate with a code',
      Object.assign(new AggregateError([], ''), {
        code: 'ER_ACCESS_DENIED_ERROR',
      }),
    ],
    [
      'an aggregate without a code',
      new AggregateError([driverError('ER_ACCESS_DENIED_ERROR')], ''),
    ],
  ])('gives the code of %s', async (_, failure) => {
    const { dataSource } = fakeDataSource({ initialize: failure });
    expect((await failureOf(dataSource)).message).toBe(
      `${PREFIX}ER_ACCESS_DENIED_ERROR`,
    );
  });

  it('gives the name of an error without a code, not its message', async () => {
    const { dataSource } = fakeDataSource({
      runMigrations: new TypeError('value-from-a-vault'),
    });
    expect((await failureOf(dataSource)).message).toBe(`${PREFIX}TypeError`);
  });

  it('silences the logger of the data source before connecting', async () => {
    const { dataSource, options } = fakeDataSource();
    const written = vi.spyOn(console, 'log');
    await runMigrations(dataSource);
    options.logger?.logMigration('Migration "First1" failed, error: secret');
    options.logger?.log('warn', 'secret');
    expect(options.logger).toBeDefined();
    expect(written).not.toHaveBeenCalled();
    written.mockRestore();
  });
});
