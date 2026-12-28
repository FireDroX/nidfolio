export type ThemeMode = 'auto' | 'dark' | 'light';
export type ThemeFont =
  'urbanist' | 'inter' | 'dm-mono' | 'figtree' | 'familjen-grotesk';

export interface Palette {
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  accent: string;
}

export interface Theme {
  name: string;
  mode: ThemeMode;
  colors: { dark: Palette; light: Palette };
  fonts: { display: ThemeFont; text: ThemeFont };
}

export interface PortfolioConfig {
  version: 1;
  mode?: ThemeMode;
  colors?: { dark?: Partial<Palette>; light?: Partial<Palette> };
  fonts?: Partial<Theme['fonts']>;
  pages?: { about?: boolean; projects?: boolean; contact?: boolean };
  achievements?: boolean;
}

export interface ThemeColor {
  value: string;
  media: string | null;
}
