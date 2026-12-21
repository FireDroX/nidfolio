import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const target = new URL('.env', root);

if (existsSync(target)) {
  console.log('.env already exists, left untouched.');
  process.exit(0);
}

const content = readFileSync(new URL('.env.example', root), 'utf8').replace(
  /^(DB_PASSWORD|MINIO_SECRET_KEY)=$/gm,
  (_, name) => `${name}=${randomBytes(32).toString('hex')}`,
);

writeFileSync(target, content, { mode: 0o600 });
console.log('.env created with generated secrets.');
