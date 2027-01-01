import { create, type Font } from 'fontkit';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { toDrawableText } from '../common/drawable-text.js';
import { PLATFORM_ROOT } from '../common/paths.js';
import type { ThemeFont } from '../rendering/theme/theme.interface.js';
import type { CvRole, CvStyle } from './cv-style.js';

const FONTS_ROOT = path.join(PLATFORM_ROOT, 'cv-fonts');
const SINGLE_WEIGHT: ThemeFont[] = ['dm-mono'];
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

function spellOut(character: string): string {
  return character <= '\u2011' ? '-' : character.normalize('NFKC');
}

function canDraw({ font }: Face, grapheme: string): boolean {
  return (
    !/\p{M}/u.test(grapheme) &&
    Array.from(grapheme).every((character) =>
      font.hasGlyphForCodePoint(character.codePointAt(0)!),
    )
  );
}

export class CvTypesetter {
  private readonly faces: Record<CvRole, Face>;
  private readonly lost = new Set<string>();
  private readonly advances = new Map<string, number>();

  private constructor(faces: Record<CvRole, Face>) {
    this.faces = faces;
  }

  static async load(fonts: CvStyle['fonts']): Promise<CvTypesetter> {
    const loaded = new Map<string, Promise<Face>>();
    const entries = await Promise.all(
      Object.entries(ROLES).map(async ([role, { family, weight }]) => {
        const name = fonts[family];
        const file = path.join(
          FONTS_ROOT,
          `${name}-${SINGLE_WEIGHT.includes(name) ? 400 : weight}.ttf`,
        );
        const face = loaded.get(file) ?? loadFace(file);
        loaded.set(file, face);
        return [role, await face] as const;
      }),
    );
    return new CvTypesetter(
      Object.fromEntries(entries) as Record<CvRole, Face>,
    );
  }

  get lostCharacters(): string[] {
    return [...this.lost];
  }

  file(role: CvRole): string {
    return this.faces[role].file;
  }

  clean(text: string, role: CvRole): string {
    const face = this.faces[role];
    const drawable = toDrawableText(
      text.replace(HYPHEN_OR_LIGATURE, (character) => {
        this.lost.add(character);
        return spellOut(character);
      }),
      (grapheme) => canDraw(face, grapheme),
      (grapheme) => this.lost.add(grapheme),
    );
    return Array.from(drawable, (character) => {
      const { id } = face.font.glyphForCodePoint(character.codePointAt(0)!);
      const written = face.codePoints.get(id);
      if (written === undefined || written === character.codePointAt(0)) {
        return character;
      }
      this.lost.add(character);
      return String.fromCodePoint(written);
    }).join('');
  }

  advance(text: string, role: CvRole): number {
    const { file, font } = this.faces[role];
    const key = `${file}\n${text}`;
    let advance = this.advances.get(key);
    if (advance === undefined) {
      advance = font.layout(text).advanceWidth / font.unitsPerEm;
      this.advances.set(key, advance);
    }
    return advance;
  }
}
