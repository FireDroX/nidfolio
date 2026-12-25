import { EN } from '../messages/en.js';
import { FR } from '../messages/fr.js';
import { formatDay, formatPeriod } from './site-dates.js';

describe('formatDay', () => {
  it.each([
    ['2026-12-24', 'fr', '24 décembre 2026'],
    ['2026-12-24', 'en', '24 December 2026'],
    ['2027-01-31', 'fr', '31 janvier 2027'],
  ] as const)('writes %s in %s', (date, locale, text) => {
    expect(formatDay(date, locale)).toBe(text);
  });
});

describe('formatPeriod', () => {
  it.each([
    ['education', '2025-09-01', null, 'Depuis septembre 2025'],
    ['next', '2027-09-01', null, 'Dès septembre 2027'],
    ['experience', '2026-08-01', '2026-08-31', 'Août 2026'],
    ['experience', '2025-11-01', '2026-06-30', 'Novembre 2025 – juin 2026'],
    ['experience', null, '2026-06-30', 'Jusqu’à juin 2026'],
    ['experience', null, null, null],
  ] as const)('writes %s from %s to %s', (kind, startedOn, endedOn, text) => {
    expect(formatPeriod({ kind, startedOn, endedOn }, 'fr', FR)).toBe(text);
  });

  it('writes in English', () => {
    expect(
      formatPeriod(
        { kind: 'education', startedOn: '2025-09-01', endedOn: null },
        'en',
        EN,
      ),
    ).toBe('Since September 2025');
  });
});
