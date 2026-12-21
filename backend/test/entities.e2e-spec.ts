import { DataSource } from 'typeorm';
import dataSource from '../src/config/data-source.js';
import { Plan } from '../src/plans/entities/plan.entity.js';
import { DailyView } from '../src/portfolios/entities/daily-view.entity.js';
import { Link } from '../src/portfolios/entities/link.entity.js';
import { PathStep } from '../src/portfolios/entities/path-step.entity.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { Skill } from '../src/portfolios/entities/skill.entity.js';
import { Project } from '../src/projects/entities/project.entity.js';
import { Report } from '../src/reports/entities/report.entity.js';
import { Template } from '../src/templates/entities/template.entity.js';
import { OauthAccount } from '../src/users/entities/oauth-account.entity.js';
import { User } from '../src/users/entities/user.entity.js';

const ENTITIES = [
  DailyView,
  Link,
  OauthAccount,
  PathStep,
  Plan,
  Portfolio,
  Project,
  Report,
  Skill,
  Template,
  User,
];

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
    dataSource.setOptions({
      database: process.env.DB_DATABASE,
      entities: ENTITIES,
      migrations: [],
    });
    database = await dataSource.initialize();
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
