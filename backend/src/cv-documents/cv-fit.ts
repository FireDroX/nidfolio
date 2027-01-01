import { splitGraphemes } from '../common/drawable-text.js';
import type {
  CvDocument,
  CvEntriesKind,
  CvEntry,
  CvOmissions,
  CvSection,
  CvSkillCategory,
} from './cv-document.interface.js';
import {
  DESCRIPTION_CAPS,
  MAX_CAPPED_PARAGRAPHS,
  MAX_CV_PDF_PAGES,
} from './cv-documents.constants.js';
import { type CvLayout, CvLayoutEngine } from './cv-layout.js';
import type { CvDensity, CvStyle } from './cv-style.js';
import type { CvTypesetter } from './cv-typesetter.js';

const ATTEMPTS: [CvDensity, number][] = [
  ['normal', 1],
  ['compact', 1],
  ['normal', MAX_CV_PDF_PAGES],
  ['compact', MAX_CV_PDF_PAGES],
];
const ENTRIES_KINDS: CvEntriesKind[] = ['experience', 'education', 'projects'];

type ReducibleSection = Exclude<CvSection, { kind: 'profile' }>;

export interface CvFit {
  layout: CvLayout;
  omissions: Omit<CvOmissions, 'characters'>;
}

function limitParagraphs(paragraphs: string[]): string[] {
  const last = MAX_CAPPED_PARAGRAPHS - 1;
  return paragraphs.length <= MAX_CAPPED_PARAGRAPHS
    ? paragraphs
    : [...paragraphs.slice(0, last), paragraphs.slice(last).join(' ')];
}

function shorten(paragraphs: string[], cap: number): string[] {
  const limited = limitParagraphs(paragraphs);
  const graphemes = splitGraphemes(limited.join('\n'));
  if (graphemes.length <= cap) {
    return limited;
  }
  let head = graphemes.slice(0, cap).join('');
  const boundary = Math.max(head.lastIndexOf(' '), head.lastIndexOf('\n'));
  head = boundary > 0 ? head.slice(0, boundary) : head.slice(0, -1);
  return `${head.replace(/[\s,;:.]+$/, '')}…`.split('\n');
}

function capDescriptions(document: CvDocument, cap: number): CvDocument {
  return {
    ...document,
    sections: document.sections.map((section) => {
      if (section.kind === 'skills') {
        return section;
      }
      if (section.kind === 'profile') {
        return { ...section, paragraphs: limitParagraphs(section.paragraphs) };
      }
      return {
        ...section,
        entries: section.entries.map((entry) => ({
          ...entry,
          description: shorten(entry.description, cap),
        })),
      };
    }),
  };
}

function countItems(section: ReducibleSection): number {
  return section.kind === 'skills'
    ? section.categories.length
    : section.entries.length;
}

function dropLastItem(section: ReducibleSection): ReducibleSection | null {
  if (countItems(section) > 1) {
    return section.kind === 'skills'
      ? { ...section, categories: section.categories.slice(0, -1) }
      : { ...section, entries: section.entries.slice(0, -1) };
  }
  if (section.kind === 'skills' && section.categories[0].items.length > 1) {
    const [{ name, items }] = section.categories;
    return {
      ...section,
      categories: [{ name, items: items.slice(0, -1) }],
    };
  }
  return null;
}

function reduce(
  document: CvDocument,
  heights: CvLayout['heights'],
): CvDocument | null {
  const reducible = document.sections.filter(
    (section): section is ReducibleSection => section.kind !== 'profile',
  );
  const several = reducible.filter((section) => countItems(section) > 1);
  const [target] = (several.length ? several : reducible).sort(
    (first, second) => heights[second.kind]! - heights[first.kind]!,
  );
  if (!target) {
    return null;
  }
  const dropped = dropLastItem(target);
  return {
    ...document,
    sections: document.sections.flatMap((section) => {
      if (section !== target) {
        return [section];
      }
      return dropped ? [dropped] : [];
    }),
  };
}

function entriesOf(document: CvDocument, kind: CvEntriesKind): CvEntry[] {
  return document.sections.flatMap((section) =>
    section.kind === kind ? section.entries : [],
  );
}

function categoriesOf(document: CvDocument): CvSkillCategory[] {
  return document.sections.flatMap((section) =>
    section.kind === 'skills' ? section.categories : [],
  );
}

function countOmissions(
  original: CvDocument,
  kept: CvDocument,
): CvFit['omissions'] {
  const removed = (kind: CvEntriesKind) =>
    entriesOf(original, kind).length - entriesOf(kept, kind).length;
  const categories = categoriesOf(original);
  const keptCategories = categoriesOf(kept);
  return {
    shortenedDescriptions: ENTRIES_KINDS.flatMap((kind) => {
      const before = entriesOf(original, kind);
      return entriesOf(kept, kind).filter(
        ({ description }, index) =>
          description.join(' ') !== before[index].description.join(' '),
      );
    }).length,
    experiences: removed('experience'),
    educations: removed('education'),
    projects: removed('projects'),
    skillCategories: categories.length - keptCategories.length,
    skills: keptCategories.reduce(
      (total, { items }, index) =>
        total + categories[index].items.length - items.length,
      0,
    ),
  };
}

export function fitCv(
  document: CvDocument,
  style: CvStyle,
  typesetter: Pick<CvTypesetter, 'advance'>,
): CvFit {
  const engine = new CvLayoutEngine(style, typesetter);
  const fit = (kept: CvDocument, layout: CvLayout): CvFit => ({
    layout,
    omissions: countOmissions(document, kept),
  });
  for (const [density, pages] of ATTEMPTS) {
    const layout = engine.layOut(document, density);
    if (layout.pages <= pages) {
      return fit(document, layout);
    }
  }
  let kept = document;
  let layout = engine.layOut(kept, 'compact');
  for (const cap of DESCRIPTION_CAPS) {
    kept = capDescriptions(document, cap);
    layout = engine.layOut(kept, 'compact');
    if (layout.pages <= MAX_CV_PDF_PAGES) {
      return fit(kept, layout);
    }
  }
  while (layout.pages > MAX_CV_PDF_PAGES) {
    const reduced = reduce(kept, layout.heights);
    if (!reduced) {
      break;
    }
    kept = reduced;
    layout = engine.layOut(kept, 'compact');
  }
  return fit(kept, layout);
}
