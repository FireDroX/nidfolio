import type { Font } from 'fontkit';

const ELLIPSIS = '…';
const TRAILING_PUNCTUATION = /[\s,;:.·-]+$/u;
const SEGMENTER = new Intl.Segmenter('und', { granularity: 'grapheme' });

export interface WrappedText {
  lines: string[];
  truncated: boolean;
}

interface Run {
  font: Font;
  text: string;
}

function splitGraphemes(text: string): string[] {
  return Array.from(SEGMENTER.segment(text), ({ segment }) => segment);
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

const COMMANDS = {
  moveTo: 'M',
  lineTo: 'L',
  quadraticCurveTo: 'Q',
  bezierCurveTo: 'C',
  closePath: 'Z',
} as const;

export class Typeface {
  constructor(private readonly fonts: Font[]) {}

  clean(text: string): string {
    const spaced = text
      .normalize('NFC')
      .replace(/\p{Default_Ignorable_Code_Point}/gu, '')
      .replace(/[\s\p{Cc}]+/gu, ' ');
    return splitGraphemes(spaced)
      .map((grapheme) => this.toDrawable(grapheme))
      .join('')
      .replace(/ {2,}/g, ' ')
      .trim();
  }

  width(text: string, size: number): number {
    return this.toRuns(text).reduce(
      (total, { font, text: run }) =>
        total + (font.layout(run).advanceWidth * size) / font.unitsPerEm,
      0,
    );
  }

  wrap(
    text: string,
    size: number,
    maxWidth: number,
    maxLines: number,
  ): WrappedText {
    const fits = (line: string) => this.width(line, size) <= maxWidth;
    const words = text.split(' ').filter(Boolean);
    const lines: string[] = [];
    let truncated = false;
    let start = 0;
    while (start < words.length && lines.length < maxLines) {
      let end = start;
      while (
        end < words.length &&
        fits(words.slice(start, end + 1).join(' '))
      ) {
        end += 1;
      }
      const isLast = lines.length === maxLines - 1;
      if (end === words.length || (!isLast && end > start)) {
        lines.push(words.slice(start, end).join(' '));
        start = end;
      } else {
        const rest = isLast ? words.slice(start).join(' ') : words[start];
        lines.push(this.cut(rest, fits));
        truncated = true;
        start += 1;
      }
    }
    return { lines, truncated };
  }

  outline(text: string, x: number, baseline: number, size: number): string {
    let pen = x;
    let data = '';
    for (const { font, text: run } of this.toRuns(text)) {
      const scale = size / font.unitsPerEm;
      const { glyphs, positions } = font.layout(run);
      glyphs.forEach((glyph, index) => {
        const { xAdvance, xOffset, yOffset } = positions[index];
        const left = pen + xOffset * scale;
        const bottom = baseline - yOffset * scale;
        for (const { command, args } of glyph.path.commands) {
          const points = args.map((value, position) =>
            round(
              position % 2 === 0
                ? left + value * scale
                : bottom - value * scale,
            ),
          );
          data += `${COMMANDS[command]}${points.join(' ')}`;
        }
        pen += xAdvance * scale;
      });
    }
    return data;
  }

  private cut(text: string, fits: (line: string) => boolean): string {
    const graphemes = splitGraphemes(text);
    const shorten = (count: number) => {
      let kept = graphemes.slice(0, count).join('');
      const wordStart = kept.lastIndexOf(' ');
      if (graphemes[count] !== ' ' && wordStart > kept.length / 2) {
        kept = kept.slice(0, wordStart);
      }
      return `${kept.replace(TRAILING_PUNCTUATION, '')}${ELLIPSIS}`;
    };
    let low = 0;
    let high = graphemes.length;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (fits(`${graphemes.slice(0, middle).join('')}${ELLIPSIS}`)) {
        low = middle;
      } else {
        high = middle - 1;
      }
    }
    return shorten(low);
  }

  private toDrawable(grapheme: string): string {
    if (this.findFont(grapheme)) {
      return grapheme;
    }
    const base = grapheme.normalize('NFD').replace(/\p{M}/gu, '');
    return this.findFont(base) ? base : '';
  }

  private findFont(grapheme: string): Font | undefined {
    const codePoints = Array.from(grapheme, (char) => char.codePointAt(0)!);
    return this.fonts.find((font) =>
      codePoints.every((codePoint) => font.hasGlyphForCodePoint(codePoint)),
    );
  }

  private toRuns(text: string): Run[] {
    const runs: Run[] = [];
    for (const grapheme of splitGraphemes(text)) {
      const font = this.findFont(grapheme) ?? this.fonts[0];
      const previous = runs.at(-1);
      if (previous?.font === font) {
        previous.text += grapheme;
      } else {
        runs.push({ font, text: grapheme });
      }
    }
    return runs;
  }
}
