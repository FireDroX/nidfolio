import type { ThemeFont } from '../../rendering/theme/theme.interface.js';
import type { Typeface } from '../typeface.js';
import { TextOutlinerService } from './text-outliner.service.js';

const FAMILIES: ThemeFont[] = ['urbanist', 'inter', 'dm-mono'];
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
  ])('removes the %s it cannot draw', (_, text, expected) => {
    expect(face.clean(text)).toBe(expected);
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
    });
    expect(face.wrap('', 48, 500, 3)).toEqual({ lines: [], truncated: false });
    expect(face.wrap(SENTENCE, 48, 500, 0).lines).toEqual([]);
  });

  it('cuts a word wider than a line and keeps the words after it', () => {
    const { lines, truncated } = face.wrap(`${LONG_WORD} fin`, 56, 500, 3);

    expect(truncated).toBe(true);
    expect(lines).toEqual([expect.stringMatching(/^Anticonst.*…$/), 'fin']);
    expect(face.width(lines[0], 56)).toBeLessThanOrEqual(500);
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
