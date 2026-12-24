import { Inject, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PLATFORM_ROOT } from '../../common/paths.js';
import type { Origins } from '../../origins/origins.interface.js';
import type { ContentRewrite } from '../../storage/services/stored-file.responder.js';
import { insertIntoPage, writeStorageTag } from '../project-page.js';

const SCRIPT_FILE = path.join(PLATFORM_ROOT, 'project/project-storage.js');
const VERSION_LENGTH = 10;

@Injectable()
export class ProjectShimService {
  private readonly script = readFileSync(SCRIPT_FILE, 'utf8');

  constructor(@Inject('Origins') private readonly origins: Origins) {}

  rewrite(address: string | null): ContentRewrite {
    const script = this.origins.isProduction
      ? this.script
      : readFileSync(SCRIPT_FILE, 'utf8');
    const tag = writeStorageTag(script, address);
    return {
      version: createHash('sha256')
        .update(tag)
        .digest('hex')
        .slice(0, VERSION_LENGTH),
      create: () => insertIntoPage(tag),
    };
  }
}
