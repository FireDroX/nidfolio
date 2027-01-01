import type {
  CvAccent,
  CvDensity,
  CvHeadings,
  CvName,
  CvRules,
  CvTheme,
  Theme,
  ThemeFont,
} from '../rendering/theme/theme.interface.js';
import {
  contrastRatio,
  MINIMUM_CONTRAST,
  mixWithWhite,
  PAPER,
  readableOn,
} from './cv-colors.js';

export type CvRole = 'name' | 'jobTitle' | 'heading' | 'entryTitle' | 'body';

export type CvSizes = Record<CvRole, number> & {
  lineHeight: number;
  sectionGap: number;
  entryGap: number;
  paragraphGap: number;
};

export interface CvStyle {
  fonts: { display: ThemeFont; text: ThemeFont };
  name: CvName;
  headings: CvHeadings;
  rules: CvRules;
  colors: {
    text: Record<CvRole, string>;
    link: string;
    decoration: string;
    tint: string;
  };
  margin: number;
  sizes: CvSizes[];
}

const INK = '#1a1a1a';
const NEUTRAL = '#9a9a9a';
const TINT_SHARE = 0.14;

const AIRY: CvSizes = {
  name: 24,
  jobTitle: 12.5,
  heading: 12,
  entryTitle: 10.5,
  body: 10.25,
  lineHeight: 1.42,
  sectionGap: 15,
  entryGap: 8.5,
  paragraphGap: 2.5,
};
const NORMAL: CvSizes = {
  name: 20,
  jobTitle: 12,
  heading: 12,
  entryTitle: 10.5,
  body: 10.25,
  lineHeight: 1.35,
  sectionGap: 11,
  entryGap: 7,
  paragraphGap: 2,
};
const DENSE: CvSizes = {
  name: 19,
  jobTitle: 11.5,
  heading: 11.5,
  entryTitle: 10.5,
  body: 10.25,
  lineHeight: 1.28,
  sectionGap: 8,
  entryGap: 4.5,
  paragraphGap: 1,
};
const COMPACT: CvSizes = {
  name: 17,
  jobTitle: 10.5,
  heading: 10.5,
  entryTitle: 9.5,
  body: 9.25,
  lineHeight: 1.3,
  sectionGap: 8,
  entryGap: 4,
  paragraphGap: 1,
};
export const LARGEST_SIZES = AIRY;
const DENSITIES: Record<CvDensity, CvSizes[]> = {
  airy: [AIRY, NORMAL, DENSE, COMPACT],
  normal: [NORMAL, DENSE, COMPACT],
  dense: [DENSE, COMPACT],
};

export const DEFAULT_CV_STYLE: CvStyle = {
  fonts: { display: 'inter', text: 'inter' },
  name: 'left',
  headings: 'plain',
  rules: 'thin',
  colors: {
    text: {
      name: INK,
      jobTitle: INK,
      heading: INK,
      entryTitle: INK,
      body: INK,
    },
    link: INK,
    decoration: NEUTRAL,
    tint: mixWithWhite(NEUTRAL, TINT_SHARE),
  },
  margin: 45,
  sizes: DENSITIES.normal,
};

export function toCvStyle(theme: Theme, cv: CvTheme): CvStyle {
  const palette = theme.colors.light;
  const ink =
    contrastRatio(palette.ink, PAPER) < MINIMUM_CONTRAST ? INK : palette.ink;
  const accent = readableOn(palette.accent, PAPER);
  const painted = (place: CvAccent) =>
    cv.accent.includes(place) ? accent : ink;
  const decoration = cv.accent.includes('rules') ? accent : NEUTRAL;
  const tint = mixWithWhite(decoration, TINT_SHARE);
  const heading = painted('headings');
  return {
    fonts: theme.fonts,
    name: cv.name,
    headings: cv.headings,
    rules: cv.rules,
    colors: {
      text: {
        name: painted('name'),
        jobTitle: painted('jobTitle'),
        heading: cv.headings === 'tinted' ? readableOn(heading, tint) : heading,
        entryTitle: painted('entryTitles'),
        body: ink,
      },
      link: painted('links'),
      decoration,
      tint,
    },
    margin: DEFAULT_CV_STYLE.margin,
    sizes: DENSITIES[cv.density],
  };
}
