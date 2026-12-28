import { SLUG_PATTERN } from '../common/variables.global.js';
import { toDistinctSlug, toProjectSlug } from './project-slug.js';

const PUBLIC_ID = 'abcdefgh12345678';

describe('toProjectSlug', () => {
  it.each([
    ['Orbite', 'orbite'],
    ['Pokeflip V2', 'pokeflip-v2'],
    ['Éditeur à Étoiles', 'editeur-a-etoiles'],
    ['Cœur & Æther', 'coeur-aether'],
    ['Straße, Ørsted, Đorđe, Łódź', 'strasse-orsted-dorde-lodz'],
    ['STRAẞE', 'strasse'],
    ['İstanbul ﬁ ２', 'istanbul-fi-2'],
    ['  --Mon  projet!!  ', 'mon-projet'],
    ['2048', '2048'],
    ['Démo 日本 2', 'demo-2'],
  ])('turns %j into %j', (name, slug) => {
    expect(toProjectSlug(name, PUBLIC_ID)).toBe(slug);
  });

  it.each(['日本語のゲーム', '🚀🎮', 'Игра', '!!!'])(
    'uses the identifier for %j',
    (name) => {
      expect(toProjectSlug(name, PUBLIC_ID)).toBe('project-abcdefgh');
    },
  );

  it('cuts a long name without a trailing hyphen', () => {
    const name = `${'a'.repeat(59)} ${'b'.repeat(20)}`;
    expect(toProjectSlug(name, PUBLIC_ID)).toBe('a'.repeat(59));
    expect(toProjectSlug('ß'.repeat(120), PUBLIC_ID)).toBe('s'.repeat(60));
  });

  it('always gives a slug the database accepts', () => {
    for (const name of ['a', '-a-', 'é'.repeat(120), '…', 'x — y']) {
      const slug = toProjectSlug(name, PUBLIC_ID);
      expect(slug).toMatch(SLUG_PATTERN);
      expect(slug.length).toBeLessThanOrEqual(60);
    }
  });
});

describe('toDistinctSlug', () => {
  it.each([
    ['orbite', 'orbite-abcdefgh'],
    ['a'.repeat(60), `${'a'.repeat(51)}-abcdefgh`],
    [`${'a'.repeat(50)}-bbbb`, `${'a'.repeat(50)}-abcdefgh`],
  ])('adds the identifier to %j within the limit', (slug, distinct) => {
    expect(toDistinctSlug(slug, PUBLIC_ID)).toBe(distinct);
    expect(distinct).toMatch(SLUG_PATTERN);
  });
});
