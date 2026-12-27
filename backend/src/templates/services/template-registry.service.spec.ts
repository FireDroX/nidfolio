import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { InvalidTemplateException } from '../../common/exceptions/rendering/invalid-template.exception.js';
import type { Origins } from '../../origins/origins.interface.js';
import { TemplateRegistryService } from './template-registry.service.js';

describe('template registry', () => {
  let folder: string;
  let registry: TemplateRegistryService;

  beforeAll(() => {
    folder = mkdtempSync(path.join(tmpdir(), 'templates-'));
    const root = path.join(folder, 'templates');
    for (const directory of [
      'templates/plain',
      'templates/draft',
      'templates/Upper',
      'outside',
    ]) {
      mkdirSync(path.join(folder, directory), { recursive: true });
    }
    for (const directory of ['templates/plain', 'templates/Upper', 'outside']) {
      writeFileSync(path.join(folder, directory, 'theme.json'), '{}');
    }
    registry = new TemplateRegistryService(
      { isProduction: false } as Origins,
      root,
    );
  });

  afterAll(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it('finds a template that has a theme', () => {
    expect(registry.find('plain')).toBe('plain');
  });

  it.each([
    'missing',
    'draft',
    'Upper',
    '',
    '.',
    '..',
    '../outside',
    'plain/',
    './plain',
    'plain\0',
  ])('finds no template for %j', (slug) => {
    expect(registry.find(slug)).toBeUndefined();
    expect(() => registry.getTheme(slug)).toThrow(InvalidTemplateException);
  });
});
