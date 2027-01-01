import type { Locale } from '../../portfolios/entities/localized-text.js';
import type { PathStepKind } from '../../portfolios/entities/path-step.entity.js';
import type { Messages } from '../messages/messages.interface.js';

export const LANGUAGE_TAGS: Record<Locale, string> = {
  fr: 'fr-FR',
  en: 'en-GB',
};

export function formatMonth(
  date: string,
  locale: Locale,
  month: 'long' | 'short' | '2-digit' = 'long',
): string {
  return new Intl.DateTimeFormat(LANGUAGE_TAGS[locale], {
    month,
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}

export function formatDay(date: string, locale: Locale): string {
  return new Intl.DateTimeFormat(LANGUAGE_TAGS[locale], {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatPeriod(
  step: {
    kind: PathStepKind;
    startedOn: string | null;
    endedOn: string | null;
  },
  locale: Locale,
  messages: Messages,
): string | null {
  const start = step.startedOn && formatMonth(step.startedOn, locale);
  const end = step.endedOn && formatMonth(step.endedOn, locale);
  if (start && end) {
    return capitalize(start === end ? start : `${start} – ${end}`);
  }
  if (start) {
    return step.kind === 'next' ? messages.from(start) : messages.since(start);
  }
  return end ? messages.until(end) : null;
}
