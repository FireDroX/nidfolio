import { InvalidShareColourException } from '../common/exceptions/images/invalid-share-colour.exception.js';
import { TextOutlinerService } from './services/text-outliner.service.js';
import type { ShareCard } from './share-card.interface.js';
import { type ShareTypefaces, writeShareImageSvg } from './share-image-svg.js';

const CARD: ShareCard = {
  title: 'Zoé Martin',
  fallbackTitle: 'zoe',
  subtitle: 'Développeuse web',
  author: 'Ada',
  address: 'example.test/zoe',
  colors: {
    bg: '#000000',
    surface: '#111111',
    ink: '#eeeeee',
    muted: '#999999',
    accent: '#ff0000',
  },
  fonts: { display: 'urbanist', text: 'inter' },
  picture: null,
};

const HOSTILE =
  '<script>alert(1)</script><image href="file:///etc/passwd"/>&"\'';

describe('writeShareImageSvg', () => {
  let faces: ShareTypefaces;

  beforeAll(async () => {
    const outliner = new TextOutlinerService();
    faces = {
      title: await outliner.typeface('urbanist', 700),
      author: await outliner.typeface('inter', 600),
      text: await outliner.typeface('inter', 400),
    };
  });

  const write = (changes: Partial<ShareCard> = {}) =>
    writeShareImageSvg({ ...CARD, ...changes }, faces);

  const pathsOf = (svg: string) =>
    [...svg.matchAll(/<path fill="([^"]+)" d="([^"]+)"\/>/g)].map(
      ([, fill, d]) => ({ fill, d }),
    );

  it('writes a 1200 × 630 image in the colours of the card', () => {
    const svg = write();

    expect(svg).toContain('width="1200" height="630"');
    expect(svg).toContain('<rect width="1200" height="630" fill="#000000"/>');
    expect(svg).toContain('fill="#ff0000"');
    expect(pathsOf(svg).map(({ fill }) => fill)).toEqual([
      '#eeeeee',
      '#999999',
      '#eeeeee',
      '#999999',
    ]);
  });

  it('never lets a text of the user into the markup', () => {
    const svg = write({
      title: HOSTILE,
      subtitle: HOSTILE,
      author: HOSTILE,
      address: HOSTILE,
    });
    const elements = new Set(
      [...svg.matchAll(/<\/?([a-zA-Z]+)/g)].map(([, name]) => name),
    );

    expect([...elements].sort()).toEqual(['path', 'rect', 'svg']);
    expect(svg).not.toMatch(
      /script|image|href|file:|passwd|alert|<text|font-family|style/,
    );
    expect(pathsOf(svg)).toHaveLength(4);
  });

  it.each(['🚀 漢字', ' - … ', ''])(
    'draws the fallback title instead of %j',
    (title) => {
      expect(write({ title })).toBe(write({ title: 'zoe' }));
    },
  );

  it('leaves out an empty subtitle or author', () => {
    expect(pathsOf(write({ subtitle: '  ', author: null }))).toHaveLength(2);
    expect(write({ subtitle: null })).toBe(write({ subtitle: '🚀' }));
  });

  it('only reads the start of a very long text', () => {
    const long = 'mot '.repeat(1_000);
    expect(write({ subtitle: `${long}a` })).toBe(write({ subtitle: long }));
  });

  it('keeps the text clear of the picture', () => {
    const title = 'Une très longue présentation de projet étudiant';
    const rightmost = (picture: ShareCard['picture']) =>
      Math.max(
        ...[
          ...pathsOf(write({ title, subtitle: title, picture }))
            .slice(0, 2)
            .map(({ d }) => d)
            .join('')
            .matchAll(/[MLQC ]?(-?[\d.]+) -?[\d.]+/g),
        ].map(([, x]) => Number(x)),
      );

    expect(rightmost({ key: 'a.webp', shape: 'thumbnail' })).toBeLessThan(600);
    expect(rightmost({ key: 'a.webp', shape: 'circle' })).toBeLessThan(760);
    expect(rightmost(null)).toBeGreaterThan(800);
  });

  it('prefers a smaller title to a word cut in two', () => {
    const word = 'Développeur';
    expect(faces.title.width(word, 88)).toBeGreaterThan(496);
    expect(faces.title.width(word, 72)).toBeLessThanOrEqual(496);

    const [{ d }] = pathsOf(
      write({ title: word, picture: { key: 'a.webp', shape: 'thumbnail' } }),
    );

    expect(d).toBe(faces.title.outline(word, 80, 180, 72));
  });

  it('continues a title too wide for the smallest size', () => {
    const word = 'Anticonstitutionnellement';
    const { lines } = faces.title.wrap(word, 56, 496, 3);
    const [{ d }] = pathsOf(
      write({ title: word, picture: { key: 'a.webp', shape: 'thumbnail' } }),
    );

    expect(lines).toHaveLength(2);
    expect(lines.join('')).toBe(word);
    expect(d).toBe(
      faces.title.outline(lines[0], 80, 165, 56) +
        faces.title.outline(lines[1], 80, 228, 56),
    );
  });

  it.each(['red', '#FFF', '"/><image href="x'])(
    'refuses the colour %j',
    (ink) => {
      expect(() => write({ colors: { ...CARD.colors, ink } })).toThrow(
        InvalidShareColourException,
      );
    },
  );
});
