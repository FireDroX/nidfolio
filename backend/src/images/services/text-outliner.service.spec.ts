import type { ThemeFont } from '../../rendering/theme/theme.interface.js';
import type { Typeface } from '../typeface.js';
import { TextOutlinerService } from './text-outliner.service.js';

const FAMILIES: ThemeFont[] = [
  'urbanist',
  'inter',
  'dm-mono',
  'figtree',
  'familjen-grotesk',
];
const LONG_WORD = 'Anticonstitutionnellement'.repeat(5).slice(0, 120);
const SENTENCE =
  'Développeuse web à la recherche d’une alternance en région parisienne dès septembre, curieuse et rigoureuse';

function pointsOf(path: string): [number, number][] {
  return [...path.matchAll(/[MLQC]([^MLQCZ]+)/g)].flatMap(([, values]) => {
    const numbers = values.trim().split(' ').map(Number);
    return Array.from(
      { length: numbers.length / 2 },
      (_, index): [number, number] => [
        numbers[index * 2],
        numbers[index * 2 + 1],
      ],
    );
  });
}

describe('TextOutlinerService', () => {
  const outliner = new TextOutlinerService();
  let face: Typeface;

  beforeAll(async () => {
    face = await outliner.typeface('urbanist', 700);
  });

  it('loads a typeface once', () => {
    expect(outliner.typeface('inter', 400)).toBe(
      outliner.typeface('inter', 400),
    );
  });

  it.each(FAMILIES)(
    'keeps accents and European letters in %s',
    async (family) => {
      const typeface = await outliner.typeface(family, 400);
      const text = 'Éléonore Łukasiewicz, Erdős Dvořák, œuvre Ægidius ñ ç ğ';
      expect(typeface.clean(text)).toBe(text);
      expect(typeface.outline('Ł', 0, 100, 50)).toMatch(/^M/);
    },
  );

  it('composes a decomposed accent', () => {
    expect(face.clean('E\u0301te\u0301')).toBe('Été');
  });

  it.each([
    ['emoji', 'Zoé 🚀 ❤️ 👩‍💻 Martin', 'Zoé Martin'],
    ['CJK', 'Zoé 漢字 かな Martin', 'Zoé Martin'],
    ['direction and zero-width marks', 'Zo\u202eé\u200b\u2066\ufeff', 'Zoé'],
    ['line breaks and controls', ' Zoé\r\n\tMartin\u0000 ', 'Zoé Martin'],
    ['unknown accents', 'q\u030b x\u20e3', 'q x'],
    ['nothing drawable', '🚀 漢字', ''],
    [
      'emoji before commas',
      'emoji 🚀, arabe عربي , puis',
      'emoji, arabe, puis',
    ],
  ])('removes the %s it cannot draw', (_, text, expected) => {
    expect(face.clean(text)).toBe(expected);
  });

  it('keeps the spaces before other punctuation', () => {
    const text = 'Projet .NET : super ! Vraiment ? Oui ; non';
    expect(face.clean(text)).toBe(text);
  });

  it('wraps on words and cuts the last line', () => {
    const { lines, truncated } = face.wrap(SENTENCE, 48, 500, 3);

    expect(lines).toHaveLength(3);
    expect(truncated).toBe(true);
    expect(lines[2]).toMatch(/\p{L}…$/u);
    for (const line of lines) {
      expect(face.width(line, 48)).toBeLessThanOrEqual(500);
      expect(SENTENCE).toContain(line.replace('…', ''));
    }
    expect(face.wrap('Zoé Martin', 48, 500, 3)).toEqual({
      lines: ['Zoé Martin'],
      truncated: false,
      splitsWord: false,
    });
    expect(face.wrap('', 48, 500, 3)).toEqual({
      lines: [],
      truncated: false,
      splitsWord: false,
    });
    expect(face.wrap(SENTENCE, 48, 500, 0).lines).toEqual([]);
  });

  it('breaks a compound word after its hyphen without adding a space', () => {
    const name = 'Éléonore-Françoise de la Très Longue Lignée';
    const width = face.width('Françoise de', 88);

    expect(face.wrap(name, 88, width, 5).lines.slice(0, 2)).toEqual([
      'Éléonore-',
      'Françoise de',
    ]);
    expect(face.wrap(name, 88, 5000, 1).lines).toEqual([name]);
    expect(face.wrap('de -12', 88, face.width('de -', 88), 2).lines).toEqual([
      'de',
      '-12',
    ]);
  });

  it('continues a word wider than a line without dropping any of it', () => {
    const { lines, truncated, splitsWord } = face.wrap(
      `${LONG_WORD} fin`,
      56,
      500,
      10,
    );

    expect({ truncated, splitsWord }).toEqual({
      truncated: false,
      splitsWord: true,
    });
    expect(lines.length).toBeGreaterThan(2);
    expect(lines.join('')).toBe(`${LONG_WORD} fin`);
    for (const line of lines) {
      expect(face.width(line, 56)).toBeLessThanOrEqual(500);
    }
  });

  it('writes a single ellipsis, at the end of the last line', () => {
    const { lines, truncated } = face.wrap('x'.repeat(300), 56, 500, 3);

    expect(truncated).toBe(true);
    expect(lines).toEqual([
      expect.stringMatching(/^x+$/),
      expect.stringMatching(/^x+$/),
      expect.stringMatching(/^x+…$/),
    ]);
    expect(face.width(lines[2], 56)).toBeLessThanOrEqual(500);
  });

  it.each([
    ['between two words', `Zoé ${LONG_WORD}`, 'Zoé Antic', 'Zoé…'],
    ['after a hyphen', 'Jean-Baptiste', 'Jean-Bapt', 'Jean…'],
    ['at the last word that fits', 'un deux trois', 'un deux tr', 'un deux…'],
    ['without doubling an ellipsis', 'Alors… voilà', 'Alors… vo', 'Alors…'],
  ])('cuts the last line %s', (_, text, room, expected) => {
    expect(face.wrap(text, 56, face.width(room, 56), 1)).toMatchObject({
      lines: [expected],
      truncated: true,
    });
  });

  it('cuts inside a word only when it is alone and too wide', () => {
    const [line] = face.wrap(LONG_WORD, 56, 500, 1).lines;

    expect(line).toMatch(/^Anticonst\p{L}*…$/u);
    expect(face.width(line, 56)).toBeLessThanOrEqual(500);
  });

  it('draws nothing when not even a letter fits', () => {
    for (const maxLines of [1, 3]) {
      expect(face.wrap('Zoé Martin', 56, 5, maxLines)).toMatchObject({
        lines: [],
        truncated: true,
      });
    }
  });

  it.each(FAMILIES)('never draws past the width in %s', async (family) => {
    const typeface = await outliner.typeface(family, 700);
    for (const [size, width] of [
      [88, 496],
      [56, 656],
      [28, 1040],
    ]) {
      const { lines } = typeface.wrap(
        `${LONG_WORD} ${SENTENCE} ${'W'.repeat(80)}`,
        size,
        width,
        6,
      );
      for (const line of lines) {
        expect(typeface.width(line, size), line).toBeLessThanOrEqual(width);
        const points = pointsOf(typeface.outline(line, 80, 300, size));
        const xs = points.map(([x]) => x);
        expect(Math.min(...xs), line).toBeGreaterThan(80 - size / 8);
        expect(Math.max(...xs), line).toBeLessThan(80 + width + size / 8);
      }
    }
  });

  it('writes outlines above the baseline with short coordinates', () => {
    const path = face.outline('H', 100, 200, 100);
    const ys = pointsOf(path).map(([, y]) => y);

    expect(path).toMatch(/^[MLQCZ\d .-]+$/);
    expect(path).not.toMatch(/\.\d{3}/);
    expect(Math.min(...ys)).toBeLessThan(150);
    expect(Math.max(...ys)).toBeLessThanOrEqual(201);
  });

  it('draws a heavier weight with other outlines', async () => {
    const light = await outliner.typeface('urbanist', 400);
    expect(light.outline('Zoé', 0, 100, 80)).not.toBe(
      face.outline('Zoé', 0, 100, 80),
    );
  });
});
