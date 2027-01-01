import { Inject, Injectable } from '@nestjs/common';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { InvalidTemplateException } from '../../common/exceptions/rendering/invalid-template.exception.js';
import { SLUG_PATTERN } from '../../common/variables.global.js';
import type { Origins } from '../../origins/origins.interface.js';
import type { CvTheme, Theme } from '../../rendering/theme/theme.interface.js';
import { DEFAULT_CV_THEME } from '../../rendering/theme/theme.js';
import {
  parseCvTheme,
  parseTheme,
} from '../../rendering/theme/theme.validator.js';

@Injectable()
export class TemplateRegistryService {
  private readonly themes = new Map<string, Theme>();
  private readonly cvThemes = new Map<string, CvTheme>();

  constructor(
    @Inject('Origins') private readonly origins: Origins,
    @Inject('TemplatesRoot') private readonly templatesRoot: string,
  ) {}

  find(slug: string): string | undefined {
    return readdirSync(this.templatesRoot).find(
      (name) =>
        name === slug &&
        SLUG_PATTERN.test(name) &&
        existsSync(this.themeFile(name)),
    );
  }

  getTheme(slug: string): Theme {
    const known = this.themes.get(slug);
    if (known !== undefined && this.origins.isProduction) {
      return known;
    }
    const found = this.findOrThrow(slug);
    const theme = parseTheme(
      found,
      JSON.parse(readFileSync(this.themeFile(found), 'utf8')),
    );
    this.themes.set(found, theme);
    return theme;
  }

  getCvTheme(slug: string): CvTheme {
    const known = this.cvThemes.get(slug);
    if (known !== undefined && this.origins.isProduction) {
      return known;
    }
    const found = this.findOrThrow(slug);
    const theme = this.readCvTheme(found);
    this.cvThemes.set(found, theme);
    return theme;
  }

  private findOrThrow(slug: string): string {
    const found = this.find(slug);
    if (found === undefined) {
      throw new InvalidTemplateException(slug, 'theme.json is missing');
    }
    return found;
  }

  private readCvTheme(slug: string): CvTheme {
    const file = path.join(this.templatesRoot, slug, 'cv.json');
    if (!existsSync(file)) {
      return DEFAULT_CV_THEME;
    }
    let value: unknown;
    try {
      value = JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      throw new InvalidTemplateException(slug, 'cv.json is not valid JSON');
    }
    return parseCvTheme(slug, value);
  }

  private themeFile(slug: string): string {
    return path.join(this.templatesRoot, slug, 'theme.json');
  }
}
