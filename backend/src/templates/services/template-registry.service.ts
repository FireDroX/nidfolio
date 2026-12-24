import { Inject, Injectable } from '@nestjs/common';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { InvalidTemplateException } from '../../common/exceptions/rendering/invalid-template.exception.js';
import { SLUG_PATTERN } from '../../common/variables.global.js';
import type { Origins } from '../../origins/origins.interface.js';
import type { Theme } from '../../rendering/theme/theme.interface.js';
import { parseTheme } from '../../rendering/theme/theme.validator.js';

@Injectable()
export class TemplateRegistryService {
  private readonly themes = new Map<string, Theme>();

  constructor(
    @Inject('Origins') private readonly origins: Origins,
    @Inject('TemplatesRoot') private readonly templatesRoot: string,
  ) {}

  exists(slug: string): boolean {
    return SLUG_PATTERN.test(slug) && existsSync(this.themeFile(slug));
  }

  getTheme(slug: string): Theme {
    const known = this.themes.get(slug);
    if (known !== undefined && this.origins.isProduction) {
      return known;
    }
    if (!this.exists(slug)) {
      throw new InvalidTemplateException(slug, 'theme.json is missing');
    }
    const theme = parseTheme(
      slug,
      JSON.parse(readFileSync(this.themeFile(slug), 'utf8')),
    );
    this.themes.set(slug, theme);
    return theme;
  }

  private themeFile(slug: string): string {
    return path.join(this.templatesRoot, slug, 'theme.json');
  }
}
