import {
  getDocument,
  OPS,
  VerbosityLevel,
} from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { CvRequest } from '../../src/cv-documents/services/cv-generator.service.js';
import type { DemoPortfolio } from '../../src/database/demo/demo-portfolio.interface.js';
import type { Link } from '../../src/portfolios/entities/link.entity.js';
import type { Locale } from '../../src/portfolios/entities/localized-text.js';
import type { PathStep } from '../../src/portfolios/entities/path-step.entity.js';
import type { Portfolio } from '../../src/portfolios/entities/portfolio.entity.js';
import type { Skill } from '../../src/portfolios/entities/skill.entity.js';
import type { Project } from '../../src/projects/entities/project.entity.js';

export interface CvTextItem {
  text: string;
  x: number;
  y: number;
  width: number;
}

export interface CvStructureNode {
  role?: string;
  type?: string;
  children?: CvStructureNode[];
}

export interface CvPaint {
  kind: 'text' | 'path' | 'image';
  tags: string[];
  glyphs: string;
  color: string;
  bounds: number[];
}

export interface CvPageContent {
  width: number;
  height: number;
  items: CvTextItem[];
  lines: string[];
  links: string[];
  structure: CvStructureNode;
  paints: CvPaint[];
  textModes: number[];
}

export interface CvPdfContent {
  title: string;
  author: string;
  language: string;
  marked: boolean;
  text: string;
  pages: CvPageContent[];
}

export function cvRequest(
  demo: DemoPortfolio,
  locale: Locale = 'fr',
): CvRequest {
  return {
    portfolio: {
      ...demo.profile,
      status: 'published',
      template: { slug: demo.template },
      config: { version: 1, ...demo.settings },
    } as unknown as Portfolio,
    content: {
      links: demo.links.map((link, position) => ({
        ...link,
        position,
      })) as Link[],
      pathSteps: demo.pathSteps as PathStep[],
      skills: Object.entries(demo.skills)
        .flatMap(([category, names]) =>
          names.map((name) => ({ category, name })),
        )
        .map((skill, position) => ({ ...skill, position })) as Skill[],
    },
    projects: demo.projects.map((project) => ({
      ...project,
      published: true,
      bundleKey: project.bundle ?? null,
      demoUrl: project.demoUrl ?? null,
      repoUrl: project.repoUrl ?? null,
    })) as unknown as Project[],
    locale,
    title: null,
    phone: null,
  };
}

export function collapse(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function toLines(items: CvTextItem[]): string[] {
  const lines: string[] = [];
  let y: number | null = null;
  for (const item of items) {
    if (item.y === y) {
      lines[lines.length - 1] += item.text;
    } else if (item.text.trim()) {
      lines.push(item.text);
      y = item.y;
    }
  }
  return lines.map(collapse);
}

export async function readCvPdf(pdf: Buffer): Promise<CvPdfContent> {
  const loading = getDocument({
    data: new Uint8Array(pdf),
    verbosity: VerbosityLevel.ERRORS,
    useSystemFonts: false,
    disableFontFace: true,
  });
  const document = await loading.promise;
  const { info } = (await document.getMetadata()) as {
    info: { Title: string; Author: string; Language: string };
  };
  const markInfo = (await document.getMarkInfo()) as Map<
    string,
    boolean
  > | null;
  const pages: CvPageContent[] = [];
  for (let number = 1; number <= document.numPages; number += 1) {
    const page = await document.getPage(number);
    const { items } = await page.getTextContent();
    const texts = items.flatMap((item) =>
      'str' in item
        ? [
            {
              text: item.str,
              x: (item.transform as number[])[4],
              y: (item.transform as number[])[5],
              width: item.width,
            },
          ]
        : [],
    );
    const annotations = (await page.getAnnotations()) as {
      unsafeUrl: string;
    }[];
    const operators = await page.getOperatorList();
    const paints: CvPaint[] = [];
    const textModes: number[] = [];
    const tags: string[] = [];
    const saved: string[] = [];
    let color = '#000000';
    operators.fnArray.forEach((operator, index) => {
      const args = operators.argsArray[index] as unknown[];
      if (
        operator === OPS.beginMarkedContent ||
        operator === OPS.beginMarkedContentProps
      ) {
        tags.push(args[0] as string);
      } else if (operator === OPS.save) {
        saved.push(color);
      } else if (operator === OPS.restore) {
        color = saved.pop() ?? color;
      } else if (operator === OPS.setFillRGBColor) {
        color = args[0] as string;
      } else if (operator === OPS.endMarkedContent) {
        tags.pop();
      } else if (operator === OPS.setTextRenderingMode) {
        textModes.push(args[0] as number);
      } else if (operator === OPS.showText) {
        const glyphs = (args[0] as ({ unicode: string } | number)[])
          .map((glyph) => (typeof glyph === 'number' ? '' : glyph.unicode))
          .join('');
        paints.push({
          kind: 'text',
          tags: [...tags],
          glyphs,
          color,
          bounds: [],
        });
      } else if (operator === OPS.constructPath) {
        paints.push({
          kind: 'path',
          tags: [...tags],
          glyphs: '',
          color,
          bounds: Array.from(args[2] as ArrayLike<number>),
        });
      } else if (
        operator === OPS.paintImageXObject ||
        operator === OPS.paintInlineImageXObject ||
        operator === OPS.paintImageMaskXObject
      ) {
        paints.push({
          kind: 'image',
          tags: [...tags],
          glyphs: '',
          color,
          bounds: [],
        });
      }
    });
    const [, , width, height] = page.view;
    pages.push({
      width,
      height,
      items: texts,
      lines: toLines(texts),
      links: annotations.map(({ unsafeUrl }) => unsafeUrl),
      structure: await page.getStructTree(),
      paints,
      textModes,
    });
  }
  await loading.destroy();
  return {
    title: info.Title,
    author: info.Author,
    language: info.Language,
    marked: markInfo?.get('Marked') === true,
    text: collapse(pages.flatMap((page) => page.lines).join('\n')),
    pages,
  };
}
