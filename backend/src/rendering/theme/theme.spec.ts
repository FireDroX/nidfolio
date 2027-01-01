import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PLATFORM_ROOT } from '../../common/paths.js';
import type { Theme } from './theme.interface.js';
import {
  applyConfig,
  DEFAULT_CV_THEME,
  listFontFiles,
  listThemeColors,
  writeThemeCss,
} from './theme.js';
import {
  parseCvTheme,
  parsePortfolioConfig,
  parseTheme,
} from './theme.validator.js';

const palette = (bg: string) => ({
  bg,
  surface: '#222222',
  ink: '#eeeeee',
  muted: '#999999',
  accent: '#b29a80',
});

const THEME: Theme = {
  name: 'Example',
  mode: 'auto',
  colors: { dark: palette('#000000'), light: palette('#ffffff') },
  fonts: { display: 'urbanist', text: 'inter' },
};

describe('CV style of a template', () => {
  const style = {
    name: 'center',
    headings: 'tinted',
    rules: 'dashed',
    density: 'airy',
    accent: ['name', 'jobTitle', 'headings', 'entryTitles', 'links', 'rules'],
  };

  it.each([style, { ...style, accent: [] }, DEFAULT_CV_THEME])(
    'accepts %j',
    (value) => {
      expect(parseCvTheme('plain', value)).toEqual(value);
    },
  );

  it.each([
    null,
    {},
    { ...style, name: 'right' },
    { ...style, headings: 'uppercase' },
    { ...style, rules: 2 },
    { ...style, density: 'compact' },
    { ...style, accent: ['body'] },
    { ...style, accent: ['name', 'name'] },
    { ...style, accent: 'name' },
    { ...style, color: '#ff0000' },
    { ...style, headings: '#ff0000' },
    { ...style, accent: undefined },
  ])('refuses %j', (value) => {
    expect(() => parseCvTheme('plain', value)).toThrow(
      /^Invalid template "plain": cv\.json/,
    );
  });
});

describe('portfolio settings', () => {
  it('use the same schema as the documentation', () => {
    const read = (file: string): unknown =>
      JSON.parse(readFileSync(file, 'utf8'));
    expect(
      read(path.join(import.meta.dirname, 'portfolio-config.schema.json')),
    ).toEqual(
      read(
        path.join(
          import.meta.dirname,
          '../../../../docs/schema/portfolio-config.schema.json',
        ),
      ),
    );
  });

  it.each([
    { version: 1 },
    { version: 1, mode: 'dark', pages: { about: false } },
    { version: 1, colors: { dark: { accent: '#ff0000' } } },
    { version: 1, achievements: true },
    { version: 1, achievements: false },
  ])('accept %j', (config) => {
    expect(parsePortfolioConfig(config)).toEqual(config);
  });

  it.each([
    null,
    {},
    { version: 2 },
    { version: 1, css: 'body{}' },
    { version: 1, colors: { dark: { accent: 'red' } } },
    { version: 1, colors: { dark: { accent: '#ff0000}</style>' } } },
    { version: 1, colors: { dark: { accent: '#ff0000\n' } } },
    { version: 1, fonts: { text: 'Comic Sans' } },
    { version: 1, pages: { home: false } },
    { version: 1, achievements: 'yes' },
    { version: 1, achievements: 1 },
  ])('refuse %j', (config) => {
    expect(() => parsePortfolioConfig(config)).toThrow('Invalid portfolio');
  });

  it('only replace the values they contain', () => {
    const theme = applyConfig(THEME, {
      version: 1,
      colors: { light: { accent: '#112233' } },
      fonts: { display: 'dm-mono' },
    });
    expect(theme.colors.light).toEqual({
      ...THEME.colors.light,
      accent: '#112233',
    });
    expect(theme.colors.dark).toEqual(THEME.colors.dark);
    expect(theme.fonts).toEqual({ display: 'dm-mono', text: 'inter' });
  });
});

describe('theme', () => {
  it('follows the system in auto mode, dark first', () => {
    const css = writeThemeCss(THEME);
    expect(css).toMatch(/^:root\{color-scheme:dark light;--bg:#000000;/);
    expect(css).toContain(
      '@media (prefers-color-scheme: light){:root{--bg:#ffffff',
    );
    expect(listThemeColors(THEME)).toHaveLength(2);
  });

  it('writes a single palette when the mode is forced', () => {
    const css = writeThemeCss({ ...THEME, mode: 'light' });
    expect(css).toContain('color-scheme:light;--bg:#ffffff');
    expect(css).not.toContain('@media');
  });

  it('contains nothing that HTML escaping would change', () => {
    expect(writeThemeCss(THEME)).not.toMatch(/[&<>"']/);
  });

  it.each([
    [
      { display: 'urbanist', text: 'urbanist' },
      ['fonts/urbanist-latin-wght-normal.woff2'],
    ],
    [
      { display: 'dm-mono', text: 'inter' },
      [
        'fonts/dm-mono-latin-400-normal.woff2',
        'fonts/inter-latin-wght-normal.woff2',
      ],
    ],
  ] as const)('lists the latin file of each font of %j', (fonts, files) => {
    expect(listFontFiles({ ...THEME, fonts })).toEqual(files);
    const faces = readFileSync(
      path.join(PLATFORM_ROOT, 'public/fonts.css'),
      'utf8',
    );
    for (const file of files) {
      expect(faces).toContain(`url(${file})`);
    }
  });

  it('refuses an incomplete theme', () => {
    expect(() => parseTheme('example', { name: 'Example' })).toThrow(
      'Invalid template "example"',
    );
  });
});
