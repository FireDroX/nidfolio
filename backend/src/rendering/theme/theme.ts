import type {
  CvTheme,
  Palette,
  PortfolioConfig,
  Theme,
  ThemeColor,
  ThemeFont,
} from './theme.interface.js';

const FONT_STACKS: Record<ThemeFont, string> = {
  urbanist: 'Urbanist, system-ui, sans-serif',
  inter: 'Inter, system-ui, sans-serif',
  'dm-mono': 'DM Mono, ui-monospace, Menlo, Consolas, monospace',
  figtree: 'Figtree, system-ui, sans-serif',
  'familjen-grotesk': 'Familjen Grotesk, system-ui, sans-serif',
};
const FONT_FILES: Record<ThemeFont, string> = {
  urbanist: 'fonts/urbanist-latin-wght-normal.woff2',
  inter: 'fonts/inter-latin-wght-normal.woff2',
  'dm-mono': 'fonts/dm-mono-latin-400-normal.woff2',
  figtree: 'fonts/figtree-latin-wght-normal.woff2',
  'familjen-grotesk': 'fonts/familjen-grotesk-latin-wght-normal.woff2',
};
const LIGHT_MEDIA = '(prefers-color-scheme: light)';
const DARK_MEDIA = '(prefers-color-scheme: dark)';

export const DEFAULT_CV_THEME: CvTheme = {
  name: 'left',
  headings: 'plain',
  rules: 'thin',
  density: 'normal',
  accent: [],
};

export function applyConfig(theme: Theme, config: PortfolioConfig): Theme {
  return {
    name: theme.name,
    mode: config.mode ?? theme.mode,
    colors: {
      dark: { ...theme.colors.dark, ...config.colors?.dark },
      light: { ...theme.colors.light, ...config.colors?.light },
    },
    fonts: { ...theme.fonts, ...config.fonts },
  };
}

export function listFontFiles({ fonts }: Theme): string[] {
  return [...new Set([fonts.display, fonts.text])].map(
    (font) => FONT_FILES[font],
  );
}

function declareColors(palette: Palette): string {
  return Object.entries(palette)
    .map(([name, value]) => `--${name}:${value}`)
    .join(';');
}

export function writeThemeCss({ mode, colors, fonts }: Theme): string {
  const fontVariables = `--font-display:${FONT_STACKS[fonts.display]};--font-text:${FONT_STACKS[fonts.text]}`;
  if (mode !== 'auto') {
    return `:root{color-scheme:${mode};${declareColors(colors[mode])};${fontVariables}}`;
  }
  return [
    `:root{color-scheme:dark light;${declareColors(colors.dark)};${fontVariables}}`,
    `@media ${LIGHT_MEDIA}{:root{${declareColors(colors.light)}}}`,
  ].join('');
}

export function listThemeColors({ mode, colors }: Theme): ThemeColor[] {
  return mode === 'auto'
    ? [
        { value: colors.dark.bg, media: DARK_MEDIA },
        { value: colors.light.bg, media: LIGHT_MEDIA },
      ]
    : [{ value: colors[mode].bg, media: null }];
}
