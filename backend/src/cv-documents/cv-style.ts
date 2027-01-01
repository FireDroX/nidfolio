import type { ThemeFont } from '../rendering/theme/theme.interface.js';

export type CvDensity = 'normal' | 'compact';
export type CvRole = 'name' | 'jobTitle' | 'heading' | 'entryTitle' | 'body';

export type CvSizes = Record<CvRole, number> & {
  lineHeight: number;
  sectionGap: number;
  entryGap: number;
  paragraphGap: number;
};

export interface CvStyle {
  fonts: { display: ThemeFont; text: ThemeFont };
  colors: { text: string; rule: string };
  margin: number;
  sizes: Record<CvDensity, CvSizes>;
}

export const DEFAULT_CV_STYLE: CvStyle = {
  fonts: { display: 'inter', text: 'inter' },
  colors: { text: '#1a1a1a', rule: '#9a9a9a' },
  margin: 45,
  sizes: {
    normal: {
      name: 20,
      jobTitle: 12,
      heading: 12,
      entryTitle: 10.5,
      body: 10.25,
      lineHeight: 1.35,
      sectionGap: 11,
      entryGap: 7,
      paragraphGap: 2,
    },
    compact: {
      name: 17,
      jobTitle: 10.5,
      heading: 10.5,
      entryTitle: 9.5,
      body: 9.25,
      lineHeight: 1.3,
      sectionGap: 8,
      entryGap: 4,
      paragraphGap: 1,
    },
  },
};
