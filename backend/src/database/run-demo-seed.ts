import dataSource from '../config/data-source.js';
import { MinioStorageService } from '../storage/services/minio.storage.service.js';
import {
  createStorageClient,
  readStorageSettings,
} from '../storage/storage.client.js';
import { DemoSeeder } from './demo/demo.seeder.js';
import { FIREDROX_PORTFOLIO } from './demo/firedrox.portfolio.js';
import { STUDENT_PORTFOLIO } from './demo/student.portfolio.js';

const settings = readStorageSettings((key) => process.env[key]);
const storage = new MinioStorageService(
  createStorageClient(settings),
  settings.bucket,
);

await storage.onModuleInit();
await dataSource.initialize();
try {
  const seeder = new DemoSeeder(dataSource, storage);
  for (const portfolio of [FIREDROX_PORTFOLIO, STUDENT_PORTFOLIO]) {
    await seeder.seed(portfolio);
    console.log(`${process.env.SITE_ORIGIN}/${portfolio.profile.username}`);
  }
} finally {
  await dataSource.destroy();
}
