import type { Font } from 'fontkit';

const ELLIPSIS = '…';
const TRAILING_PUNCTUATION = /[\s,;:.·…-]+$/u;
const HYPHEN_BREAK = /(?<=[\p{L}\p{N}]\p{M}*[-‐])(?=[\p{L}\p{N}])/u;
const SEGMENTER = new Intl.Segmenter('und', { granularity: 'grapheme' });

export interface WrappedText {
  lines: string[];
  truncated: boolean;
  splitsWord: boolean;
}

interface Piece {
  text: string;
  separator: '' | ' ';
}

type Fits = (line: string) => boolean;

interface Run {
  font: Font;
  text: string;
}

function splitGraphemes(text: string): string[] {
  return Array.from(SEGMENTER.segment(text), ({ segment }) => segment);
}

function splitPieces(text: string): Piece[] {
  return text
    .split(' ')
    .filter(Boolean)
    .flatMap((word) =>
      word.split(HYPHEN_BREAK).map((part, index): Piece => ({
        text: part,
        separator: index ? '' : ' ',
      })),
    );
}

function joinPieces(pieces: Piece[]): string {
  return pieces
    .map(({ text, separator }, index) => (index ? separator + text : text))
    .join('');
}

function countFitting(pieces: Piece[], fits: Fits): number {
  let count = 0;
  while (
    count < pieces.length &&
    fits(joinPieces(pieces.slice(0, count + 1)))
  ) {
    count += 1;
  }
  return count;
}

function longestStart(text: string, fits: Fits): string {
  const graphemes = splitGraphemes(text);
  let low = 0;
  let high = graphemes.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (fits(graphemes.slice(0, middle).join(''))) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }
  return graphemes.slice(0, low).join('');
}

function addEllipsis(line: string): string {
  return `${line.replace(TRAILING_PUNCTUATION, '')}${ELLIPSIS}`;
}

function cutLastLine(pieces: Piece[], fits: Fits): string {
  const count = countFitting(pieces, (line) => fits(addEllipsis(line)));
  return addEllipsis(
    count
      ? joinPieces(pieces.slice(0, count))
      : longestStart(pieces[0].text, (start) => fits(`${start}${ELLIPSIS}`)),
  );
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
      .replace(/ ,/g, ',')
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
    const pieces = splitPieces(text);
    const lines: string[] = [];
    let splitsWord = false;
    while (pieces.length && lines.length < maxLines) {
      const count = countFitting(pieces, fits);
      if (count === pieces.length) {
        lines.push(joinPieces(pieces.splice(0)));
      } else if (lines.length === maxLines - 1) {
        const line = cutLastLine(pieces, fits);
        if (fits(line)) {
          lines.push(line);
        }
        break;
      } else if (count) {
        lines.push(joinPieces(pieces.splice(0, count)));
      } else {
        const [piece] = pieces;
        const start = longestStart(piece.text, fits);
        if (!start) {
          break;
        }
        lines.push(start);
        pieces[0] = { ...piece, text: piece.text.slice(start.length) };
        splitsWord = true;
      }
    }
    return { lines, truncated: pieces.length > 0, splitsWord };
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
