import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Origins } from '../../origins/origins.interface.js';
import type { SiteContext } from '../interfaces/site-context.interface.js';
import { LIQUID_LIMITS } from '../rendering.constants.js';
import {
  LiquidRendererService,
  type PlatformContext,
} from './liquid-renderer.service.js';
import type { SiteAssetsService } from './site-assets.service.js';

describe('LiquidRendererService', () => {
  let root: string;
  let renderer: LiquidRendererService;
  let templates = 0;

  async function render(source: string, values: object = {}): Promise<string> {
    const slug = `template-${++templates}`;
    await mkdir(path.join(root, slug));
    await writeFile(path.join(root, slug, 'page.liquid'), source);
    return renderer.renderPage(
      slug,
      { page: { key: 'page' }, ...values } as unknown as SiteContext,
      {} as PlatformContext,
    );
  }

  beforeAll(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'liquid-'));
    renderer = new LiquidRendererService(
      { isProduction: true } as Origins,
      root,
      {} as SiteAssetsService,
    );
  });

  afterAll(() => rm(root, { recursive: true, force: true }));

  it('escapes every output', async () => {
    await expect(render('{{ name }}', { name: '<b title="x">' })).resolves.toBe(
      '&lt;b title=&#34;x&#34;&gt;',
    );
  });

  it('reads the own properties of its values only', async () => {
    const item = Object.assign(
      Object.create({ inherited: 'secret' }) as object,
      { own: 'mine' },
    );
    await expect(
      render('[{{ item.inherited }}][{{ item.own }}]', { item }),
    ).resolves.toBe('[][mine]');
  });

  it('refuses an unknown filter', async () => {
    await expect(render('{{ "a" | unknown }}')).rejects.toThrow(
      /undefined filter/,
    );
  });

  it.each([
    [
      'parsing',
      'a'.repeat(LIQUID_LIMITS.parseLimit + 1),
      /parse length limit exceeded/,
    ],
    [
      'memory',
      `{% for i in (1..${LIQUID_LIMITS.memoryLimit + 1}) %}{% endfor %}`,
      /memory alloc limit exceeded/,
    ],
    [
      'rendering time',
      '{% for i in (1..3000) %}{% for j in (1..3000) %}{% if j %}{% endif %}{% endfor %}{% endfor %}',
      /template render limit exceeded/,
    ],
  ])('stops at its limit of %s', async (_, source, reason) => {
    await expect(render(source)).rejects.toThrow(reason);
  });
});
