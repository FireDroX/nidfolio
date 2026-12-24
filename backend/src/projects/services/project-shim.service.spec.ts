import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { text } from 'node:stream/consumers';
import { PLATFORM_ROOT } from '../../common/paths.js';
import type { Origins } from '../../origins/origins.interface.js';
import { ProjectShimService } from './project-shim.service.js';

const SCRIPT = readFileSync(
  path.join(PLATFORM_ROOT, 'project/project-storage.js'),
  'utf8',
);

describe('ProjectShimService', () => {
  const service = new ProjectShimService({ isProduction: false } as Origins);

  it('inserts the storage script into a page', async () => {
    const rewrite = service.rewrite(null);
    const page = Readable.from(['<!doctype html><p>ok</p>'], {
      objectMode: false,
    }).pipe(rewrite.create());
    expect(await text(page)).toBe(
      `<!doctype html><script>${SCRIPT}</script><p>ok</p>`,
    );
  });

  it('changes its version with the address', () => {
    const versions = [null, 'https://a.test/x', 'https://a.test/y'].map(
      (address) => service.rewrite(address).version,
    );
    expect(new Set(versions).size).toBe(3);
    expect(service.rewrite(null).version).toBe(versions[0]);
    expect(versions[0]).toMatch(/^[0-9a-f]{10}$/);
  });

  it('holds nothing that would close its own tag early', () => {
    expect(SCRIPT).not.toMatch(/<\/script|<script|<!--/i);
  });
});
