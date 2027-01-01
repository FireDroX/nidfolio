import { create, type Font } from 'fontkit';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { toDrawableText } from '../common/drawable-text.js';
import { PLATFORM_ROOT } from '../common/paths.js';
import type { ThemeFont } from '../rendering/theme/theme.interface.js';
import type { CvRole, CvStyle } from './cv-style.js';

const FONTS_ROOT = path.join(PLATFORM_ROOT, 'cv-fonts');
const HAS_BOLD: Record<ThemeFont, boolean> = {
  urbanist: true,
  inter: true,
  'dm-mono': false,
  figtree: true,
  'familjen-grotesk': true,
};
const FALLBACK_FONTS: ThemeFont[] = ['inter', 'familjen-grotesk'];
const ROLES: Record<CvRole, { family: 'display' | 'text'; weight: number }> = {
  name: { family: 'display', weight: 700 },
  jobTitle: { family: 'display', weight: 400 },
  heading: { family: 'display', weight: 700 },
  entryTitle: { family: 'text', weight: 700 },
  body: { family: 'text', weight: 400 },
};
const HYPHEN_OR_LIGATURE = /[\u2010\u2011\ufb00-\ufb06]/g;
const COMMON_CHARACTER = /[ -~\u00a0-\u00ffŒœŠšŸŽžƒˆ˜–—‘’‚“”„†‡•…‰‹›€™]/;

interface Face {
  file: string;
  font: Font;
  codePoints: Map<number, number>;
}

interface RoleFaces {
  chosen: Face;
  fallback: Face[];
  every: Face[];
}

export interface CvSegment {
  file: string;
  text: string;
}

function rank(codePoint: number): number {
  return COMMON_CHARACTER.test(String.fromCodePoint(codePoint)) ? 0 : 1;
}

function writtenCodePoints(font: Font): Map<number, number> {
  const codePoints = new Map<number, number>();
  const preferred = font.characterSet
    .filter((codePoint) => !/\p{C}/u.test(String.fromCodePoint(codePoint)))
    .sort((first, second) => rank(first) - rank(second) || first - second);
  for (const codePoint of preferred) {
    const { id } = font.glyphForCodePoint(codePoint);
    if (!codePoints.has(id)) {
      codePoints.set(id, codePoint);
    }
  }
  return codePoints;
}

async function loadFace(file: string): Promise<Face> {
  const font = create(await readFile(file)) as Font;
  return { file, font, codePoints: writtenCodePoints(font) };
}

const faces = new Map<string, Promise<Face>>();

function face(name: ThemeFont, weight: number): Promise<Face> {
  const file = path.join(
    FONTS_ROOT,
    `${name}-${HAS_BOLD[name] ? weight : 400}.ttf`,
  );
  const loaded = faces.get(file) ?? loadFace(file);
  faces.set(file, loaded);
  return loaded;
}

function spellOut(character: string): string {
  return character <= '\u2011' ? '-' : character.normalize('NFKC');
}

function has({ font }: Face, character: string): boolean {
  return font.hasGlyphForCodePoint(character.codePointAt(0)!);
}

function written({ font, codePoints }: Face, character: string): string {
  const codePoint = codePoints.get(
    font.glyphForCodePoint(character.codePointAt(0)!).id,
  );
  return codePoint === undefined ? character : String.fromCodePoint(codePoint);
}

function canDraw(candidate: Face, grapheme: string): boolean {
  return (
    !/\p{M}/u.test(grapheme) &&
    Array.from(grapheme).every((character) => has(candidate, character))
  );
}

function split(
  text: string,
  chosen: Face,
  fallback: Face[],
): { face: Face; text: string }[] {
  const parts: { face: Face; text: string }[] = [];
  for (const character of text) {
    const previous = parts.at(-1);
    const drawn =
      [chosen, ...fallback].find(
        (candidate) =>
          has(candidate, character) &&
          written(candidate, character) === character,
      ) ?? chosen;
    if (previous && (character === ' ' || previous.face === drawn)) {
      previous.text += character;
    } else {
      parts.push({ face: drawn, text: character });
    }
  }
  return parts;
}

function measure(text: string, chosen: Face, fallback: Face[]): number {
  return split(text, chosen, fallback).reduce(
    (total, { face: { font }, text: part }) =>
      total + font.layout(part).advanceWidth / font.unitsPerEm,
    0,
  );
}

export class CvTypesetter {
  private readonly faces: Record<CvRole, RoleFaces>;
  private readonly lost = new Set<string>();
  private readonly advances = new Map<string, number>();
  private readonly widest = new Map<string, number>();

  private constructor(roles: Record<CvRole, RoleFaces>) {
    this.faces = roles;
  }

  static async load(fonts: CvStyle['fonts']): Promise<CvTypesetter> {
    const entries = await Promise.all(
      Object.entries(ROLES).map(async ([role, { family, weight }]) => {
        const load = (names: ThemeFont[]) =>
          Promise.all(names.map((name) => face(name, weight)));
        const [chosen, ...fallback] = await load([
          fonts[family],
          ...FALLBACK_FONTS,
        ]);
        const every = await load(Object.keys(HAS_BOLD) as ThemeFont[]);
        return [role, { chosen, fallback, every }] as const;
      }),
    );
    return new CvTypesetter(
      Object.fromEntries(entries) as Record<CvRole, RoleFaces>,
    );
  }

  get lostCharacters(): string[] {
    return [...this.lost];
  }

  file(role: CvRole): string {
    return this.faces[role].chosen.file;
  }

  ascent(role: CvRole): number {
    const { font } = this.faces[role].chosen;
    return font.ascent / font.unitsPerEm;
  }

  clean(text: string, role: CvRole): string {
    const { fallback } = this.faces[role];
    const drawable = toDrawableText(
      text.replace(HYPHEN_OR_LIGATURE, (character) => {
        this.lost.add(character);
        return spellOut(character);
      }),
      (grapheme) => fallback.some((candidate) => canDraw(candidate, grapheme)),
      (grapheme) => this.lost.add(grapheme),
    );
    return Array.from(drawable, (character) => {
      const source = fallback.find((candidate) => has(candidate, character));
      const kept = source ? written(source, character) : character;
      if (kept !== character) {
        this.lost.add(character);
      }
      return kept;
    }).join('');
  }

  segments(text: string, role: CvRole): CvSegment[] {
    const { chosen, fallback } = this.faces[role];
    return split(text, chosen, fallback).map((segment) => ({
      file: segment.face.file,
      text: segment.text,
    }));
  }

  advance(text: string, role: CvRole): number {
    const key = `${role}\n${text}`;
    let advance = this.advances.get(key);
    if (advance === undefined) {
      const { chosen, fallback } = this.faces[role];
      advance = measure(text, chosen, fallback);
      this.advances.set(key, advance);
    }
    return advance;
  }

  widestAdvance(text: string, role: CvRole): number {
    const key = `${role}\n${text}`;
    let advance = this.widest.get(key);
    if (advance === undefined) {
      const { every, fallback } = this.faces[role];
      advance = Math.max(
        ...every.map((chosen) => measure(text, chosen, fallback)),
      );
      this.widest.set(key, advance);
    }
    return advance;
  }
}
