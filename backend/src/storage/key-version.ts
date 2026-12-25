import path from 'node:path';

export function keyVersion(key: string): string {
  return path.parse(key).name;
}
