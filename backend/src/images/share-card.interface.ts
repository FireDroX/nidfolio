import type { Palette, Theme } from '../rendering/theme/theme.interface.js';

export type PictureShape = 'circle' | 'thumbnail';

export interface SharePicture {
  key: string;
  shape: PictureShape;
}

export interface ShareCard {
  title: string;
  fallbackTitle: string;
  subtitle: string | null;
  author: string | null;
  address: string;
  colors: Palette;
  fonts: Theme['fonts'];
  picture: SharePicture | null;
}
