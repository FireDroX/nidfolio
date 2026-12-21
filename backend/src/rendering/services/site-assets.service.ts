import { Inject, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { PageNotFoundException } from '../../common/exceptions/rendering/page-not-found.exception.js';
import { PLATFORM_ROOT } from '../../common/paths.js';
import { TEMPLATE_SLUG_PATTERN } from '../../common/variables.global.js';
import type { Origins } from '../../origins/origins.interface.js';

const PLATFORM_PUBLIC_ROOT = path.join(PLATFORM_ROOT, 'public');
const VERSION_LENGTH = 10;

@Injectable()
export class SiteAssetsService {
  private readonly versions = new Map<string, string>();

  constructor(
    @Inject('Origins') private readonly origins: Origins,
    @Inject('TemplatesRoot') private readonly templatesRoot: string,
  ) {}

  platformUrl(file: string): string {
    const version = this.version(path.join(PLATFORM_PUBLIC_ROOT, file));
    return `/assets/platform/${file}?v=${version}`;
  }

  templateUrl(slug: string, file: string): string {
    const version = this.version(path.join(this.templatesRoot, slug, file));
    return `/assets/templates/${slug}/${file}?v=${version}`;
  }

  resolvePlatformFile(file: string): string {
    return this.resolveInside(PLATFORM_PUBLIC_ROOT, file);
  }

  resolveTemplateFile(slug: string, file: string): string {
    const isPublic = file === 'style.css' || file.startsWith('assets/');
    if (!TEMPLATE_SLUG_PATTERN.test(slug) || !isPublic) {
      throw new PageNotFoundException();
    }
    const root = path.join(this.templatesRoot, slug);
    return this.resolveInside(
      file === 'style.css' ? root : path.join(root, 'assets'),
      file.replace(/^assets\//, ''),
    );
  }

  private resolveInside(root: string, file: string): string {
    const resolved = path.resolve(root, file);
    const isInside = resolved.startsWith(root + path.sep);
    const isHidden = file.split('/').some((part) => part.startsWith('.'));
    if (
      !isInside ||
      isHidden ||
      file.includes('\0') ||
      !existsSync(resolved) ||
      !statSync(resolved).isFile()
    ) {
      throw new PageNotFoundException();
    }
    return resolved;
  }

  private version(file: string): string {
    const known = this.versions.get(file);
    if (known !== undefined && this.origins.isProduction) {
      return known;
    }
    const version = createHash('sha256')
      .update(readFileSync(file))
      .digest('hex')
      .slice(0, VERSION_LENGTH);
    this.versions.set(file, version);
    return version;
  }
}
