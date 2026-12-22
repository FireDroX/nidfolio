import { randomInt } from 'node:crypto';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
export const PUBLIC_ID_LENGTH = 16;

export function createPublicId(): string {
  return Array.from(
    { length: PUBLIC_ID_LENGTH },
    () => ALPHABET[randomInt(ALPHABET.length)],
  ).join('');
}
