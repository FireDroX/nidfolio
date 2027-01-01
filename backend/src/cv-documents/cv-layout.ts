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
import {
  type CvRole,
  type CvSizes,
  type CvStyle,
  LARGEST_SIZES,
} from './cv-style.js';
import type { CvTypesetter } from './cv-typesetter.js';

export type CvTag = 'H1' | 'H2' | 'H3' | 'P';

export interface CvLine {
  page: number;
  top: number;
  left: number;
  runs: CvPart[];
}

interface CvArea {
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface CvStroke {
  page: number;
  from: [number, number];
  to: [number, number];
  lineWidth: number;
  dash: number | null;
}

export type CvShape =
  | (CvArea & { kind: 'band'; radius: number })
  | (CvArea & { kind: 'box'; lineWidth: number })
  | (CvStroke & { kind: 'line' });

export interface CvBlock {
  tag: CvTag;
  role: CvRole;
  lines: CvLine[];
  shapes: CvShape[];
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
  centred: boolean;
}

interface DraftSection {
  kind: CvSectionKind | null;
  drafts: Draft[];
}

const RULE_SPACE = 4;
const RULE_OFFSET = 1.5;
const FRAMED_RULE_OFFSET = 3;
const RULES = {
  thin: { lineWidth: 0.5, dash: null },
  thick: { lineWidth: 2, dash: null },
  dashed: { lineWidth: 0.8, dash: 3 },
};
const LETTER_SPACING = 0.05;
const HEADING_INDENTS: Record<CvStyle['headings'], number> = {
  plain: 0,
  spaced: 0,
  bar: 0.9,
  tinted: 0.7,
  boxed: 0.6,
  underlined: 0,
};
const BAR_WIDTH = 3;
const BOX_WIDTH = 0.8;
const BAND_RADIUS = 4;
const UNDERLINE_WIDTH = 2.5;
const UNDERLINE_LENGTH = 2.4;

export function letterSpacing(
  style: CvStyle,
  role: CvRole,
  size: number,
): number {
  return role === 'heading' && style.headings === 'spaced'
    ? LETTER_SPACING * size
    : 0;
}

function framed({ headings }: CvStyle): boolean {
  return headings === 'tinted' || headings === 'boxed';
}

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

interface Frame {
  margin: number;
  left: (draft: Draft, runs: CvPart[]) => number;
  decorate: (draft: Draft, lines: CvLine[]) => CvShape[];
}

function paginate(
  sections: DraftSection[],
  sizes: CvSizes,
  { margin, left, decorate }: Frame,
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
      const runs = toRuns(line);
      const placed = { page, top: y, left: left(draft, runs), runs };
      y += leading;
      return placed;
    });
    let shapes: CvShape[] = [];
    if (draft.tag === 'H2') {
      shapes = decorate(draft, lines);
      y += RULE_SPACE;
    }
    return { tag: draft.tag, role: draft.role, lines, shapes };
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

export type CvMeasurer = Pick<
  CvTypesetter,
  'advance' | 'ascent' | 'widestAdvance'
>;

export class CvLayoutEngine {
  private readonly style: CvStyle;
  private readonly typesetter: CvMeasurer;
  private readonly wrapped = new Map<string, CvPart[][]>();

  constructor(style: CvStyle, typesetter: CvMeasurer) {
    this.style = style;
    this.typesetter = typesetter;
  }

  layOut(document: CvDocument, sizes: CvSizes): CvLayout {
    const sections = [
      { kind: null, drafts: this.toHeader(document, sizes) },
      ...document.sections.map((section) => ({
        kind: section.kind,
        drafts: this.toSection(section, document, sizes),
      })),
    ];
    return paginate(sections, sizes, {
      margin: this.style.margin,
      left: (draft, runs) => this.left(draft, runs, sizes),
      decorate: (draft, lines) => this.decorate(draft, lines, sizes),
    });
  }

  private width(text: string, role: CvRole, size: number): number {
    return (
      this.typesetter.advance(text, role) * size +
      letterSpacing(this.style, role, size) * text.length
    );
  }

  private indent(role: CvRole, size: number): number {
    return role === 'heading' ? HEADING_INDENTS[this.style.headings] * size : 0;
  }

  private left(draft: Draft, runs: CvPart[], sizes: CvSizes): number {
    const size = sizes[draft.role];
    const left = this.style.margin + this.indent(draft.role, size);
    if (!draft.centred) {
      return left;
    }
    const used = this.lineWidth(runs, draft.role, size);
    return left + (CV_PAGE.width - 2 * this.style.margin - used) / 2;
  }

  private lineWidth(runs: CvPart[], role: CvRole, size: number): number {
    return runs.reduce(
      (total, { text }) => total + this.width(text, role, size),
      0,
    );
  }

  private decorate(draft: Draft, lines: CvLine[], sizes: CvSizes): CvShape[] {
    const { headings, rules, margin } = this.style;
    const size = sizes[draft.role];
    const first = lines[0];
    const last = lines.at(-1)!;
    const ascent = this.typesetter.ascent(draft.role) * size;
    const end = last.top + lineHeight(draft, sizes);
    const top = first.top + ascent - 1.02 * size;
    const around = {
      page: first.page,
      y: top,
      height: last.top + ascent + 0.4 * size - top,
    };
    const stroke = (
      from: [number, number],
      to: [number, number],
      lineWidth: number,
      dash: number | null = null,
    ): CvShape => ({
      kind: 'line',
      page: last.page,
      from,
      to,
      lineWidth,
      dash,
    });
    const shapes: CvShape[] = [];
    if (headings === 'tinted') {
      shapes.push({
        ...around,
        kind: 'band',
        x: margin,
        width: CV_PAGE.width - 2 * margin,
        radius: BAND_RADIUS,
      });
    }
    if (headings === 'boxed') {
      const widest = Math.max(
        ...lines.map(({ runs }) => this.lineWidth(runs, draft.role, size)),
      );
      shapes.push({
        ...around,
        kind: 'box',
        x: margin + BOX_WIDTH / 2,
        width: widest + 2 * this.indent(draft.role, size),
        lineWidth: BOX_WIDTH,
      });
    }
    if (headings === 'bar') {
      const x = margin + BAR_WIDTH / 2;
      shapes.push(
        stroke(
          [x, first.top + ascent - 0.82 * size],
          [x, last.top + ascent + 0.22 * size],
          BAR_WIDTH,
        ),
      );
    }
    const below =
      headings === 'underlined'
        ? Math.max(end + RULE_OFFSET, last.top + ascent + 0.55 * size)
        : end + (framed(this.style) ? FRAMED_RULE_OFFSET : RULE_OFFSET);
    if (rules !== 'none') {
      const { lineWidth, dash } = RULES[rules];
      shapes.push(
        stroke(
          [margin, below],
          [CV_PAGE.width - margin, below],
          lineWidth,
          dash,
        ),
      );
    }
    if (headings === 'underlined') {
      shapes.push(
        stroke(
          [margin, below],
          [margin + UNDERLINE_LENGTH * size, below],
          UNDERLINE_WIDTH,
        ),
      );
    }
    return shapes;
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
      centred: false,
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
    for (const draft of drafts) {
      draft.centred = this.style.name === 'center';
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

  private cut(word: string, role: CvRole): string[] {
    const maxWidth = CV_PAGE.width - 2 * this.style.margin;
    const width = (text: string) =>
      this.typesetter.widestAdvance(text, role) * LARGEST_SIZES[role];
    return width(word) > maxWidth ? splitWord(word, maxWidth, width) : [word];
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
    const padded = framed(this.style) ? 2 : 1;
    const maxWidth =
      CV_PAGE.width - 2 * this.style.margin - padded * this.indent(role, size);
    const width = (text: string) => this.width(text, role, size);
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
      const pieces = this.cut(word.text, role);
      if (pieces.length > 1) {
        endLine();
      }
      pieces.forEach((text, index) => {
        if (index || used + width(text) > maxWidth) {
          endLine();
        }
        line.push({ text, url: word.url });
        used += width(`${text} `);
      });
    }
    endLine();
    return lines;
  }
}
