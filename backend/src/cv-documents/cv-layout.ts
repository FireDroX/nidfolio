import { splitGraphemes } from '../common/drawable-text.js';
import type {
  CvContactLine,
  CvDocument,
  CvEntry,
  CvPart,
  CvSection,
  CvSectionKind,
} from './cv-document.interface.js';
import { CV_PAGE } from './cv-documents.constants.js';
import type { CvDensity, CvRole, CvSizes, CvStyle } from './cv-style.js';
import type { CvTypesetter } from './cv-typesetter.js';

export type CvTag = 'H1' | 'H2' | 'H3' | 'P';

export interface CvLine {
  page: number;
  top: number;
  runs: CvPart[];
}

export interface CvBlock {
  tag: CvTag;
  role: CvRole;
  lines: CvLine[];
  rule: { page: number; top: number } | null;
}

export interface CvLayout {
  sizes: CvSizes;
  pages: number;
  sections: CvBlock[][];
  heights: Partial<Record<CvSectionKind, number>>;
}

interface Draft {
  tag: CvTag;
  role: CvRole;
  lines: CvPart[][];
  gap: number;
  keepWithNext: boolean;
}

interface DraftSection {
  kind: CvSectionKind | null;
  drafts: Draft[];
}

const RULE_SPACE = 4;
const RULE_OFFSET = 1.5;

function words(text: string, url: string | null = null): CvPart[] {
  return text
    .split(' ')
    .filter(Boolean)
    .map((word) => ({ text: word, url }));
}

function toRuns(line: CvPart[]): CvPart[] {
  const runs: CvPart[] = [];
  line.forEach(({ text, url }, index) => {
    const spaced = index < line.length - 1 ? `${text} ` : text;
    const previous = runs.at(-1);
    if (previous && previous.url === url) {
      previous.text += spaced;
    } else {
      runs.push({ text: spaced, url });
    }
  });
  return runs;
}

function splitWord(
  word: string,
  maxWidth: number,
  width: (text: string) => number,
): string[] {
  const graphemes = splitGraphemes(word);
  const chunks: string[] = [];
  let start = 0;
  while (start < graphemes.length) {
    let end = start;
    let used = 0;
    while (end < graphemes.length && used <= maxWidth) {
      used += width(graphemes[end]);
      end += 1;
    }
    while (
      end > start + 1 &&
      width(graphemes.slice(start, end).join('')) > maxWidth
    ) {
      end -= 1;
    }
    chunks.push(graphemes.slice(start, end).join(''));
    start = end;
  }
  return chunks;
}

function lineHeight(draft: Pick<Draft, 'role'>, sizes: CvSizes): number {
  return sizes[draft.role] * sizes.lineHeight;
}

function height(draft: Draft, sizes: CvSizes): number {
  return (
    draft.lines.length * lineHeight(draft, sizes) +
    (draft.tag === 'H2' ? RULE_SPACE : 0)
  );
}

function keptHeight(drafts: Draft[], from: number, sizes: CvSizes): number {
  let total = 0;
  let index = from;
  while (drafts[index].keepWithNext && index + 1 < drafts.length) {
    total += height(drafts[index], sizes) + drafts[index + 1].gap;
    index += 1;
  }
  return total + lineHeight(drafts[index], sizes);
}

function paginate(
  sections: DraftSection[],
  sizes: CvSizes,
  margin: number,
): CvLayout {
  const drafts = sections.flatMap((section) => section.drafts);
  const bottom = CV_PAGE.height - margin;
  let page = 0;
  let y = margin;
  let index = 0;
  const turnIfNeeded = (needed: number) => {
    if (y > margin && y + needed > bottom) {
      page += 1;
      y = margin;
    }
  };
  const place = (draft: Draft): CvBlock => {
    const leading = lineHeight(draft, sizes);
    const needed = draft.keepWithNext
      ? keptHeight(drafts, index, sizes)
      : leading;
    index += 1;
    turnIfNeeded((y > margin ? draft.gap : 0) + needed);
    y += y > margin ? draft.gap : 0;
    const lines = draft.lines.map((line) => {
      turnIfNeeded(leading);
      const placed = { page, top: y, runs: toRuns(line) };
      y += leading;
      return placed;
    });
    let rule: CvBlock['rule'] = null;
    if (draft.tag === 'H2') {
      rule = { page, top: y + RULE_OFFSET };
      y += RULE_SPACE;
    }
    return { tag: draft.tag, role: draft.role, lines, rule };
  };
  const placed = sections.map((section) => section.drafts.map(place));
  const heights: CvLayout['heights'] = {};
  for (const { kind, drafts: list } of sections) {
    if (kind) {
      heights[kind] = list.reduce(
        (total, draft) => total + draft.gap + height(draft, sizes),
        0,
      );
    }
  }
  return { sizes, pages: page + 1, sections: placed, heights };
}

export class CvLayoutEngine {
  private readonly style: CvStyle;
  private readonly typesetter: Pick<CvTypesetter, 'advance'>;
  private readonly wrapped = new Map<string, CvPart[][]>();

  constructor(style: CvStyle, typesetter: Pick<CvTypesetter, 'advance'>) {
    this.style = style;
    this.typesetter = typesetter;
  }

  layOut(document: CvDocument, density: CvDensity): CvLayout {
    const sizes = this.style.sizes[density];
    const sections = [
      { kind: null, drafts: this.toHeader(document, sizes) },
      ...document.sections.map((section) => ({
        kind: section.kind,
        drafts: this.toSection(section, document, sizes),
      })),
    ];
    return paginate(sections, sizes, this.style.margin);
  }

  private draft(
    tag: CvTag,
    role: CvRole,
    content: CvPart[],
    sizes: CvSizes,
    gap = 0,
  ): Draft {
    return {
      tag,
      role,
      lines: this.wrap(content, role, sizes[role]),
      gap,
      keepWithNext: tag === 'H2',
    };
  }

  private toHeader(document: CvDocument, sizes: CvSizes): Draft[] {
    const { name, jobTitle, contacts, availability, labels } = document;
    const drafts = [this.draft('H1', 'name', words(name), sizes)];
    if (jobTitle) {
      drafts.push(
        this.draft('P', 'jobTitle', words(jobTitle), sizes, sizes.paragraphGap),
      );
    }
    contacts.forEach((line, index) => {
      drafts.push(
        this.draft(
          'P',
          'body',
          this.contactWords(line, labels.separator),
          sizes,
          index ? 0 : sizes.entryGap,
        ),
      );
    });
    if (availability) {
      drafts.push(
        this.draft('P', 'body', words(availability), sizes, sizes.entryGap),
      );
    }
    return drafts;
  }

  private contactWords(
    { label, parts }: CvContactLine,
    separator: string,
  ): CvPart[] {
    return [
      ...(label === null ? [] : words(`${label}${separator}`)),
      ...parts.flatMap((part, index) => [
        ...(index ? words('|') : []),
        ...words(part.text, part.url),
      ]),
    ];
  }

  private toSection(
    section: CvSection,
    { labels }: CvDocument,
    sizes: CvSizes,
  ): Draft[] {
    const heading = this.draft(
      'H2',
      'heading',
      words(section.heading),
      sizes,
      sizes.sectionGap,
    );
    const paragraph = (text: string) =>
      this.draft('P', 'body', words(text), sizes, sizes.paragraphGap);
    if (section.kind === 'profile') {
      return [heading, ...section.paragraphs.map(paragraph)];
    }
    if (section.kind === 'skills') {
      return [
        heading,
        ...section.categories.map(({ name, items }) =>
          paragraph(
            `${name ? `${name}${labels.separator}` : ''}${items.join(', ')}`,
          ),
        ),
      ];
    }
    return [
      heading,
      ...section.entries.flatMap((entry, index) =>
        this.toEntry(
          entry,
          labels,
          sizes,
          index ? sizes.entryGap : sizes.paragraphGap,
        ),
      ),
    ];
  }

  private toEntry(
    entry: CvEntry,
    labels: CvDocument['labels'],
    sizes: CvSizes,
    gap: number,
  ): Draft[] {
    const { title, subtitle, description, technologies, link } = entry;
    const body = (content: CvPart[], space = sizes.paragraphGap) =>
      this.draft('P', 'body', content, sizes, space);
    const head = [
      ...(title ? [this.draft('H3', 'entryTitle', words(title), sizes)] : []),
      ...(subtitle.length ? [body(words(subtitle.join(' | ')), 0)] : []),
    ];
    const drafts = [
      ...head,
      ...description.map((text) => body(words(text))),
      ...(technologies.length
        ? [
            body(
              words(
                `${labels.technologies}${labels.separator}${technologies.join(', ')}`,
              ),
            ),
          ]
        : []),
      ...(link ? [body(words(link.text, link.url))] : []),
    ];
    drafts.forEach((draft, index) => {
      draft.keepWithNext = index < head.length && index < drafts.length - 1;
    });
    if (drafts.length) {
      drafts[0].gap = gap;
    }
    return drafts;
  }

  private wrap(content: CvPart[], role: CvRole, size: number): CvPart[][] {
    const key = `${role} ${size} ${JSON.stringify(content)}`;
    let lines = this.wrapped.get(key);
    if (!lines) {
      lines = this.breakLines(content, role, size);
      this.wrapped.set(key, lines);
    }
    return lines;
  }

  private breakLines(
    content: CvPart[],
    role: CvRole,
    size: number,
  ): CvPart[][] {
    const maxWidth = CV_PAGE.width - 2 * this.style.margin;
    const width = (text: string) => this.typesetter.advance(text, role) * size;
    const lines: CvPart[][] = [];
    let line: CvPart[] = [];
    let used = 0;
    const endLine = () => {
      if (line.length) {
        lines.push(line);
      }
      line = [];
      used = 0;
    };
    for (const word of content) {
      if (used + width(word.text) > maxWidth) {
        endLine();
      }
      let rest = word.text;
      if (width(rest) > maxWidth) {
        const chunks = splitWord(rest, maxWidth, width);
        rest = chunks.pop()!;
        lines.push(...chunks.map((text) => [{ text, url: word.url }]));
      }
      line.push({ text: rest, url: word.url });
      used += width(`${rest} `);
    }
    endLine();
    return lines;
  }
}
