import type { DataSource } from 'typeorm';
import { DemoSeeder } from '../../src/database/demo/demo.seeder.js';
import { FIREDROX_PORTFOLIO } from '../../src/database/demo/firedrox.portfolio.js';
import { STUDENT_PORTFOLIO } from '../../src/database/demo/student.portfolio.js';
import type { StorageService } from '../../src/storage/services/storage.service.js';
import { User } from '../../src/users/entities/user.entity.js';
import { openTestDatabase } from './test-database.js';
import { openTestStorage } from './test-storage.js';

export const DEMOS = [FIREDROX_PORTFOLIO, STUDENT_PORTFOLIO];

export interface DemoContent {
  database: DataSource;
  storage: StorageService;
  seeder: DemoSeeder;
  seedAll: () => Promise<void>;
  close: () => Promise<void>;
}

export async function openDemoContent(): Promise<DemoContent> {
  const database = await openTestDatabase();
  const storage = await openTestStorage();
  const seeder = new DemoSeeder(database, storage);
  const seedAll = async () => {
    for (const demo of DEMOS) {
      await seeder.seed(demo);
    }
  };
  await seedAll();
  return {
    database,
    storage,
    seeder,
    seedAll,
    close: async () => {
      await storage.deleteMany(await storage.listKeys('portfolios/'));
      await database.manager.deleteAll(User);
      await database.destroy();
    },
  };
}
