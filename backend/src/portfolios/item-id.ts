import { ITEM_ID_PATTERN } from '../common/variables.global.js';

export function parseItemId(value: string): number | null {
  return ITEM_ID_PATTERN.test(value) ? Number(value) : null;
}
