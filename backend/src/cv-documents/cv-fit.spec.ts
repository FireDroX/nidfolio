import type {
  CvDocument,
  CvEntry,
  CvSection,
} from './cv-document.interface.js';
import { fitCv } from './cv-fit.js';
import type { CvBlock, CvLayout } from './cv-layout.js';
import {
  type CvSizes,
  type CvStyle,
  DEFAULT_CV_STYLE,
  toCvStyle,
} from './cv-style.js';
import type { CvDensity, Theme } from '../rendering/theme/theme.interface.js';
import { DEFAULT_CV_THEME } from '../rendering/theme/theme.js';

const widestAdvance = (text: string) => text.length * 0.9;
const TYPESETTER = {
  advance: (text: string) => text.length * 0.5,
  ascent: () => 1,
  widestAdvance,
};
const SETTING = { style: DEFAULT_CV_STYLE, typesetter: TYPESETTER };

function document(sections: CvSection[] = []): CvDocument {
  return {
    locale: 'fr',
    language: 'fr-FR',
    username: 'camille',
    name: 'Camille Durand',
    jobTitle: 'Développeuse',
    labels: { separator: ' : ', technologies: 'Technologies' },
    contacts: [{ label: null, parts: [{ text: 'Lyon', url: null }] }],
    availability: 'Recherche un stage',
    sections,
  };
}

function entry(title: string, descriptionLength = 0): CvEntry {
  return {
    title,
    subtitle: ['Lyon'],
    description: descriptionLength
      ? ['mot '.repeat(descriptionLength / 4).trim()]
      : [],
    technologies: [],
    link: null,
  };
}

function entries(
  kind: 'experience' | 'education' | 'projects',
  count: number,
  descriptionLength = 0,
): CvSection {
  return {
    kind,
    heading: kind,
    entries: Array.from({ length: count }, (_, index) =>
      entry(`${kind}-${index}`, descriptionLength),
    ),
  };
}

function skills(categories: number, items: number): CvSection {
  return {
    kind: 'skills',
    heading: 'skills',
    categories: Array.from({ length: categories }, (_, category) => ({
      name: `category-${category}`,
      items: Array.from({ length: items }, (_, item) => `skill-${item}`),
    })),
  };
}

const profile = (paragraphs: string[]): CvSection => ({
  kind: 'profile',
  heading: 'profile',
  paragraphs,
});

const fit = (sections: CvSection[]) => fitCv(document(sections), SETTING);

const PALETTE = {
  bg: '#ffffff',
  surface: '#ffffff',
  ink: '#1a1a1a',
  muted: '#555555',
  accent: '#1a1a1a',
};
const THEME: Theme = {
  name: 'Plain',
  mode: 'light',
  colors: { dark: PALETTE, light: PALETTE },
  fonts: { display: 'inter', text: 'inter' },
};
const DENSITIES: CvDensity[] = ['airy', 'normal', 'dense'];

const styleOf = (density: CvDensity): CvStyle =>
  toCvStyle(THEME, { ...DEFAULT_CV_THEME, density });

const spacings = (sizes: CvSizes) => [
  ...(['name', 'jobTitle', 'heading', 'entryTitle', 'body'] as const).map(
    (role) => sizes[role] * sizes.lineHeight,
  ),
  sizes.sectionGap,
  sizes.entryGap,
  sizes.paragraphGap,
];

const text = ({ sections }: CvLayout) =>
  sections
    .flat()
    .flatMap(({ lines }) =>
      lines.map(({ runs }) => runs.map((run) => run.text).join('')),
    );

const linesOfPage = ({ sections }: CvLayout, page: number) =>
  sections
    .flat()
    .flatMap((block: CvBlock) =>
      block.lines
        .filter((line) => line.page === page)
        .map(({ top }) => ({ tag: block.tag, top })),
    );

describe('fitCv', () => {
  it('breaks lines on spaces only, and splits only a word longer than the line', () => {
    const url = `https://exemple.fr/${'a'.repeat(200)}`;
    const words = `${'porte-clés '.repeat(20)}fin`;
    const { layout } = fit([
      profile([words]),
      {
        kind: 'projects',
        heading: 'projects',
        entries: [{ ...entry('x'), link: { text: url, url } }],
      },
    ]);
    const lines = text(layout);
    const maxCharacters = (595.28 - 90) / (0.5 * 10.25);
    expect(lines.every((line) => line.length <= maxCharacters)).toBe(true);
    const wrapped = lines.filter((line) => line.includes('porte'));
    expect(wrapped.length).toBeGreaterThan(1);
    expect(wrapped.join(' ')).toBe(words);
    const split = layout.sections[2].at(-1)!.lines;
    expect(split.length).toBeGreaterThan(1);
    expect(split.map(({ runs }) => runs[0].text).join('')).toBe(url);
    expect(split.every(({ runs }) => runs[0].url === url)).toBe(true);
  });

  it('keeps one page at normal spacing, then dense, then compact, then takes two', () => {
    const seen = new Set<string>();
    for (let count = 1; ; count += 1) {
      const { layout, omissions } = fit([entries('experience', count)]);
      if (omissions.experiences > 0) {
        break;
      }
      const { pages, sizes } = layout;
      seen.add(`${pages} ${sizes.body} ${sizes.lineHeight}`);
    }
    expect([...seen]).toEqual([
      '1 10.25 1.35',
      '1 10.25 1.28',
      '1 9.25 1.3',
      '2 10.25 1.35',
      '2 10.25 1.28',
      '2 9.25 1.3',
    ]);
  });

  it.each(DENSITIES)(
    'tries the spacings of %s from the roomiest to the tightest',
    (density) => {
      const steps = styleOf(density).sizes.map(spacings);
      expect(steps.length).toBeGreaterThan(1);
      steps.slice(1).forEach((step, index) => {
        step.forEach((value, measure) => {
          expect(value).toBeLessThanOrEqual(steps[index][measure]);
        });
        expect(step).not.toEqual(steps[index]);
      });
    },
  );

  it('never prints the body of a roomier density smaller than that of a tighter one', () => {
    const seen = new Set<string>();
    for (let count = 1; count <= 60; count += 1) {
      const cv = document([entries('experience', count, 150)]);
      const layouts = DENSITIES.map(
        (density) =>
          fitCv(
            cv,
            { style: styleOf(density), typesetter: TYPESETTER },
            SETTING,
          ).layout,
      );
      const bodies = layouts.map(({ sizes }) => sizes.body);
      expect(bodies).toEqual([...bodies].sort((a, b) => b - a));
      expect(new Set(layouts.map(({ pages }) => pages)).size).toBe(1);
      seen.add(`${layouts[0].pages} ${bodies[0]}`);
    }
    expect([...seen]).toEqual(
      expect.arrayContaining(['1 10.25', '1 9.25', '2 10.25', '2 9.25']),
    );
  });

  it('never leaves a heading or an entry title at the bottom of a page', () => {
    let broken = 0;
    for (let filler = 1; filler <= 90; filler += 1) {
      const { layout } = fit([
        profile(Array.from({ length: filler }, () => 'ligne')),
        entries('experience', 12, 200),
        entries('projects', 4, 200),
        skills(3, 2),
      ]);
      for (let page = 0; page < layout.pages - 1; page += 1) {
        const lines = linesOfPage(layout, page);
        expect(['H2', 'H3']).not.toContain(lines.at(-1)!.tag);
        broken += 1;
      }
      for (let page = 0; page < layout.pages; page += 1) {
        for (const { top } of linesOfPage(layout, page)) {
          expect(top).toBeLessThan(841.89 - DEFAULT_CV_STYLE.margin);
        }
      }
    }
    expect(broken).toBeGreaterThan(0);
  });

  it.each([
    [600, 12],
    [300, 19],
    [150, 25],
  ])(
    'first cuts the descriptions at %i characters, at a word',
    (cap, count) => {
      const { layout, omissions } = fit([entries('experience', count, 2000)]);
      expect(layout.pages).toBe(2);
      expect(omissions).toMatchObject({
        shortenedDescriptions: count,
        experiences: 0,
      });
      const joined = text(layout).join(' ');
      const description = /(?:mot )*mot…/.exec(joined)![0];
      expect(description.length).toBeLessThanOrEqual(cap);
      expect(description.length).toBeGreaterThan(cap - 5);
    },
  );

  it('then removes the last item of the tallest section, one at a time', () => {
    const { layout, omissions } = fit([
      entries('experience', 40, 150),
      entries('education', 3),
      entries('projects', 3),
      skills(2, 3),
    ]);
    const lines = text(layout);
    expect(layout.pages).toBe(2);
    expect(omissions.experiences).toBeGreaterThan(0);
    expect(omissions).toMatchObject({
      educations: 0,
      projects: 0,
      skillCategories: 0,
      skills: 0,
    });
    expect(lines).toContain('experience-0');
    expect(lines).toContain(`experience-${39 - omissions.experiences}`);
    expect(lines).not.toContain(`experience-${40 - omissions.experiences}`);
    expect(lines).toContain('projects-2');
  });

  it('removes the last skills of a lone category before the category', () => {
    const { layout, omissions } = fit([
      profile(['mot '.repeat(2500).trim()]),
      skills(1, 400),
    ]);
    expect(layout.pages).toBe(2);
    expect(omissions.skillCategories).toBe(0);
    expect(omissions.skills).toBeGreaterThan(0);
    expect(omissions.skills).toBeLessThan(400);
    expect(text(layout).join(' ')).toContain(`skill-${399 - omissions.skills}`);
  });

  it('never removes the profile or the header, even when nothing else helps', () => {
    const long = 'mot '.repeat(6000).trim();
    const { layout, omissions } = fit([
      profile([long]),
      entries('experience', 2),
      skills(1, 2),
    ]);
    expect(layout.pages).toBeGreaterThan(2);
    expect(omissions).toMatchObject({ experiences: 2, skillCategories: 1 });
    expect(text(layout).join(' ')).toContain(long);
    expect(text(layout)).toContain('Camille Durand');
    expect(layout.sections).toHaveLength(2);
  });

  it('joins the many short lines of a profile instead of cutting them', () => {
    const { layout, omissions } = fit([
      profile(Array.from({ length: 300 }, () => 'a')),
      entries('experience', 2),
    ]);
    expect(layout.pages).toBeLessThanOrEqual(2);
    expect(omissions.experiences).toBe(0);
    expect(text(layout).join(' ').match(/\ba\b/g)).toHaveLength(300);
  });

  const wide = {
    style: DEFAULT_CV_STYLE,
    typesetter: {
      advance: widestAdvance,
      ascent: () => 1,
      widestAdvance,
    },
  };

  it('cuts a word at the same places whatever the font and the sizes', () => {
    const url = `https://exemple.fr/${'a'.repeat(200)}`;
    const cv = document([profile([`voir ${url} en ligne`])]);
    const settings = DENSITIES.flatMap((density) =>
      [TYPESETTER, wide.typesetter].map((typesetter) => ({
        style: styleOf(density),
        typesetter,
      })),
    );
    const cuts = settings.map((setting) =>
      text(fitCv(cv, setting).layout).join(' '),
    );
    expect(cuts[0]).toContain('a a');
    expect(new Set(cuts).size).toBe(1);
  });

  it('cuts a word that only some fonts would make longer than the line', () => {
    const word = 'a'.repeat(70);
    const { layout } = fit([profile([word])]);
    const pieces = layout.sections[1].at(-1)!.lines;
    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.map(({ runs }) => runs[0].text).join('')).toBe(word);
  });

  it.each([
    ['fits', entries('experience', 24, 150)],
    ['does not fit', entries('experience', 60, 150)],
  ])(
    'keeps what the reference keeps when it %s, and shrinks the rest',
    (outcome, section) => {
      const cv = document([section]);
      const expected = fitCv(cv, SETTING);
      expect(expected.omissions.experiences > 0).toBe(
        outcome === 'does not fit',
      );
      const { layout, omissions } = fitCv(cv, wide, SETTING);
      expect(omissions).toEqual(expected.omissions);
      expect(layout.pages).toBe(2);
      expect(layout.sizes.body).toBeLessThan(9.25);
      expect(layout.sizes.lineHeight).toBe(1.3);
      expect(text(layout).join(' ')).toBe(text(expected.layout).join(' '));
    },
  );

  it('does not grow back what the reference removed in a narrower font', () => {
    const cv = document([entries('experience', 60, 150)]);
    const expected = fitCv(cv, wide);
    const { layout, omissions } = fitCv(cv, SETTING, wide);
    expect(omissions.experiences).toBeGreaterThan(0);
    expect(omissions).toEqual(expected.omissions);
    expect(layout.sizes.body).toBeGreaterThanOrEqual(9.25);
  });
});
