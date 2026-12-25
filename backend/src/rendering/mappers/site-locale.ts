import {
  LOCALES,
  type Locale,
  type LocalizedText,
} from '../../portfolios/entities/localized-text.js';
import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';

export function listLocales({
  headline,
  defaultLocale,
}: Pick<Portfolio, 'headline' | 'defaultLocale'>): Locale[] {
  return LOCALES.filter(
    (locale) => locale === defaultLocale || headline[locale]?.trim(),
  );
}

export function resolveLocale(
  portfolio: Portfolio,
  requested: string | null,
): Locale {
  return (
    listLocales(portfolio).find((locale) => locale === requested) ??
    portfolio.defaultLocale
  );
}

export function localize(
  text: LocalizedText | null,
  locale: Locale,
  defaultLocale: Locale,
): string | null {
  const candidates = [
    text?.[locale],
    text?.[defaultLocale],
    ...LOCALES.map((code) => text?.[code]),
  ];
  return candidates.find((value) => value?.trim()) ?? null;
}
