import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { InvalidTemplateException } from '../../common/exceptions/rendering/invalid-template.exception.js';
import type { Origins } from '../../origins/origins.interface.js';
import { DEFAULT_CV_THEME } from '../../rendering/theme/theme.js';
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

  function writeCvStyle(content: string): void {
    writeFileSync(path.join(folder, 'templates/plain/cv.json'), content);
  }

  afterEach(() => {
    rmSync(path.join(folder, 'templates/plain/cv.json'), { force: true });
  });

  afterAll(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it('gives the default CV style to a template without cv.json', () => {
    expect(registry.getCvTheme('plain')).toEqual(DEFAULT_CV_THEME);
  });

  it('reads the CV style of a template', () => {
    const style = { ...DEFAULT_CV_THEME, name: 'center' };
    writeCvStyle(JSON.stringify(style));
    expect(registry.getCvTheme('plain')).toEqual(style);
  });

  it.each(['{}', '{ "name": ', ''])('refuses the cv.json %j', (content) => {
    writeCvStyle(content);
    expect(() => registry.getCvTheme('plain')).toThrow(
      InvalidTemplateException,
    );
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
    expect(() => registry.getCvTheme(slug)).toThrow(InvalidTemplateException);
  });
});
