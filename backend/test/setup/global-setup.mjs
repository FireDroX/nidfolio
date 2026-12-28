import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { config } from 'dotenv';
import mysql from 'mysql2/promise';

const backendRoot = path.resolve(import.meta.dirname, '../..');

export default async function setup() {
  config({ path: path.join(backendRoot, '../.env'), quiet: true });
  const database = `${process.env.DB_DATABASE ?? 'nidfolio'}_test`;

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
  });
  await connection.query(`DROP DATABASE IF EXISTS \`${database}\``);
  await connection.query(`CREATE DATABASE \`${database}\``);
  await connection.end();

  for (const script of ['migration:run', 'migration:revert', 'migration:run']) {
    execFileSync('pnpm', ['run', '--silent', script], {
      cwd: backendRoot,
      env: { ...process.env, DB_DATABASE: database },
      stdio: ['ignore', 'ignore', 'inherit'],
      shell: process.platform === 'win32',
    });
  }

  const migrated = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database,
  });
  await migrated.query("UPDATE templates SET min_plan = 'free'");
  await migrated.end();
}
