import { LOCALES } from '../entities/localized-text.js';
import { ORDERED_ITEMS_MAX_COUNT } from '../path.constants.js';

export const NO_CONTROL_CHARACTER = String.raw`^[^\p{Cc}]*$`;

const PLAIN_TEXT = String.raw`^(?=.*\S)[^\p{Cc}\p{Cs}]+$`;

export function plainText(maxLength: number) {
  return { type: 'string', minLength: 1, maxLength, pattern: PLAIN_TEXT };
}

export function optionalText(maxLength: number, pattern?: string) {
  return {
    type: ['string', 'null'],
    maxLength,
    ...(pattern !== undefined && { pattern }),
  };
}

export function translatedText(maxLength: number, pattern?: string) {
  return {
    type: 'object',
    additionalProperties: false,
    minProperties: 1,
    properties: Object.fromEntries(
      LOCALES.map((locale) => [locale, optionalText(maxLength, pattern)]),
    ),
  };
}

export function orderSchema(property: string) {
  return {
    type: 'object',
    additionalProperties: false,
    required: [property],
    properties: {
      [property]: {
        type: 'array',
        maxItems: ORDERED_ITEMS_MAX_COUNT,
        items: { type: 'integer' },
      },
    },
  };
}
