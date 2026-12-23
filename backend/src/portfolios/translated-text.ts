import { cleanText } from './clean-text.js';
import type { TranslatedTextDto } from './dto/profile-response.dto.js';
import type { TranslatedTextChanges } from './dto/update-profile.dto.js';
import { LOCALES, type LocalizedText } from './entities/localized-text.js';

export function mergeText(
  current: LocalizedText | null,
  changes: TranslatedTextChanges,
): LocalizedText {
  const merged: LocalizedText = { ...current };
  for (const locale of LOCALES) {
    const value = changes[locale];
    if (value === undefined) {
      continue;
    }
    const text = cleanText(value);
    if (text === null) {
      delete merged[locale];
    } else {
      merged[locale] = text;
    }
  }
  return merged;
}

export function nullWhenEmpty(text: LocalizedText): LocalizedText | null {
  return Object.keys(text).length > 0 ? text : null;
}

export function toTranslatedText(
  text: LocalizedText | null,
): TranslatedTextDto {
  return { fr: text?.fr ?? null, en: text?.en ?? null };
}
