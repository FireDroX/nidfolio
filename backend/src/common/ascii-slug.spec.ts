import { toAsciiSlug } from './ascii-slug.js';

describe('toAsciiSlug', () => {
  it.each([
    ['Chloé Lefèvre', 'chloe-lefevre'],
    ['  Łukasz  Ørsted-Weiß ', 'lukasz-orsted-weiss'],
    ['Игорь', ''],
  ])('turns %j into %j', (text, slug) => {
    expect(toAsciiSlug(text, 80)).toBe(slug);
  });

  it('cuts without a trailing hyphen', () => {
    expect(toAsciiSlug('abc def', 4)).toBe('abc');
  });
});
