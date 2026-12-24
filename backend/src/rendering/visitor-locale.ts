import type { Request } from 'express';
import { LOCALES, type Locale } from '../portfolios/entities/localized-text.js';

export function readRequestedLocale(request: Request): Locale | null {
  return LOCALES.find((locale) => locale === request.query.lang) ?? null;
}

export function readVisitorLocale(request: Request): Locale {
  return (
    readRequestedLocale(request) ??
    (request.acceptsLanguages(['fr', 'en']) === 'en' ? 'en' : 'fr')
  );
}
