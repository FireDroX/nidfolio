import path from 'node:path';

const BACKEND_ROOT = path.resolve(import.meta.dirname, '../..');
export const REPOSITORY_ROOT = path.resolve(BACKEND_ROOT, '..');

export const ENV_FILE = path.join(REPOSITORY_ROOT, '.env');
export const TEMPLATES_ROOT = path.join(REPOSITORY_ROOT, 'templates');
export const PLATFORM_ROOT = path.join(BACKEND_ROOT, 'platform');
export const DEMO_ROOT = path.join(BACKEND_ROOT, 'demo');
export const BACKEND_MANIFEST = path.join(BACKEND_ROOT, 'package.json');
