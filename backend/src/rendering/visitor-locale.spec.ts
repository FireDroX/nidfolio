import type { Request } from 'express';
import { readRequestedLocale, readVisitorLocale } from './visitor-locale.js';

function visitor(lang: unknown, preferred: string | false = 'fr'): Request {
  return {
    query: { lang },
    acceptsLanguages: () => preferred,
  } as unknown as Request;
}

describe('readVisitorLocale', () => {
  it.each([
    [undefined, 'fr', 'fr'],
    [undefined, 'en', 'en'],
    [undefined, false, 'fr'],
    ['en', 'fr', 'en'],
    ['fr', 'en', 'fr'],
    ['de', 'en', 'en'],
    ['', 'en', 'en'],
    ['EN', 'fr', 'fr'],
    [['en'], 'fr', 'fr'],
    [{ en: 'en' }, 'fr', 'fr'],
  ] as const)(
    'reads ?lang=%j with a browser preferring %s as %s',
    (lang, preferred, locale) => {
      expect(readVisitorLocale(visitor(lang, preferred))).toBe(locale);
    },
  );

  it('tells an explicit language from a guessed one', () => {
    expect(readRequestedLocale(visitor('en'))).toBe('en');
    expect(readRequestedLocale(visitor(undefined, 'en'))).toBeNull();
    expect(readRequestedLocale(visitor('de'))).toBeNull();
  });
});
