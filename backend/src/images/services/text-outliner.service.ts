import { Injectable } from '@nestjs/common';
import { create, type Font } from 'fontkit';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PLATFORM_ROOT } from '../../common/paths.js';
import type { ThemeFont } from '../../rendering/theme/theme.interface.js';
import { Typeface } from '../typeface.js';

const FONTS_ROOT = path.join(PLATFORM_ROOT, 'public', 'fonts');
const FALLBACK_FAMILY: ThemeFont = 'inter';
const FONT_FILES: Record<ThemeFont, string[]> = {
  urbanist: [
    'urbanist-latin-wght-normal.woff2',
    'urbanist-latin-ext-wght-normal.woff2',
  ],
  inter: ['inter-latin-wght-normal.woff2', 'inter-latin-ext-wght-normal.woff2'],
  'dm-mono': [
    'dm-mono-latin-400-normal.woff2',
    'dm-mono-latin-ext-400-normal.woff2',
  ],
  figtree: [
    'figtree-latin-wght-normal.woff2',
    'figtree-latin-ext-wght-normal.woff2',
  ],
  'familjen-grotesk': [
    'familjen-grotesk-latin-wght-normal.woff2',
    'familjen-grotesk-latin-ext-wght-normal.woff2',
  ],
};

@Injectable()
export class TextOutlinerService {
  private readonly typefaces = new Map<string, Promise<Typeface>>();

  typeface(family: ThemeFont, weight: number): Promise<Typeface> {
    const name = `${family}:${weight}`;
    let typeface = this.typefaces.get(name);
    if (!typeface) {
      typeface = this.load(family, weight).catch((error: unknown) => {
        this.typefaces.delete(name);
        throw error;
      });
      this.typefaces.set(name, typeface);
    }
    return typeface;
  }

  private async load(family: ThemeFont, weight: number): Promise<Typeface> {
    const files = new Set([
      ...FONT_FILES[family],
      ...FONT_FILES[FALLBACK_FAMILY],
    ]);
    const fonts = await Promise.all(
      [...files].map(async (file) => {
        const font = create(
          await readFile(path.join(FONTS_ROOT, file)),
        ) as Font;
        return font.variationAxes.wght
          ? font.getVariation({ wght: weight })
          : font;
      }),
    );
    return new Typeface(fonts);
  }
}
