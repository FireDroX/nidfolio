import './load-env.js';
import { DataSource } from 'typeorm';

const extension = import.meta.filename.endsWith('.ts') ? 'ts' : 'js';

export default new DataSource({
  type: 'mysql',
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  charset: 'utf8mb4',
  timezone: 'Z',
  dateStrings: ['DATE'],
  synchronize: false,
  entities: [`${import.meta.dirname}/../**/*.entity.${extension}`],
  migrations: [`${import.meta.dirname}/../database/migrations/*.${extension}`],
});
