import './config/load-env.js';
import { validateEnvironment } from './config/env.validation.js';
import { runMigrations } from './database/run-migrations.js';

try {
  validateEnvironment(process.env);
  const { default: dataSource } = await import('./config/data-source.js');
  await runMigrations(dataSource);
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}

await import('./main.js');
