import { randomBytes } from 'node:crypto';
import '../../src/config/load-env.js';

process.env.DB_DATABASE = `${process.env.DB_DATABASE ?? 'nidfolio'}_test`;
process.env.MINIO_BUCKET = `${process.env.MINIO_BUCKET ?? 'nidfolio'}-test`;
process.env.GITHUB_CLIENT_ID = 'test-client-id';
process.env.GITHUB_CLIENT_SECRET = 'test-client-secret';
process.env.TURNSTILE_SITE_KEY = 'test-turnstile-site-key';
process.env.TURNSTILE_SECRET_KEY = 'test-turnstile-secret-key';
process.env.BUGSINK_DSN = '';
process.env.CLOUDFLARE_ACCOUNT_ID = '';
process.env.CLOUDFLARE_AI_TOKEN = '';
process.env.CLOUDFLARE_AI_MODEL = '';
process.env.JWT_ACCESS_SECRET ??= randomBytes(32).toString('hex');
process.env.JWT_REFRESH_SECRET ??= randomBytes(32).toString('hex');
