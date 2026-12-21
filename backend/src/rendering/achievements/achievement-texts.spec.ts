import { MESSAGES } from '../messages/messages.js';
import { ACHIEVEMENT_EMOJIS, ACHIEVEMENT_KEYS } from './achievement-catalog.js';

describe('achievement texts', () => {
  it.each(['fr', 'en'] as const)('cover every achievement in %s', (locale) => {
    const texts = MESSAGES[locale].achievements;
    expect(Object.keys(texts)).toEqual(ACHIEVEMENT_KEYS);
    for (const { name, description, hint } of Object.values(texts)) {
      for (const text of [name, description, hint]) {
        expect(text.trim()).not.toBe('');
      }
    }
  });

  it('have an emoji each', () => {
    expect(Object.values(ACHIEVEMENT_EMOJIS).every(Boolean)).toBe(true);
  });
});
