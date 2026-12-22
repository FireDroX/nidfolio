import { cleanText } from './clean-text.js';

describe('cleanText', () => {
  it.each([
    ['Ada', 'Ada'],
    ['  Ada Lovelace \n', 'Ada Lovelace'],
    ['first\n\nsecond', 'first\n\nsecond'],
    ['a\ud800b', 'a\ufffdb'],
    ['', null],
    [' \t\n\u00a0', null],
    [null, null],
  ])('reads %j as %j', (value, text) => {
    expect(cleanText(value)).toBe(text);
  });
});
