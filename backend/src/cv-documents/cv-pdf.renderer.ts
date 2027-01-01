import { buffer } from 'node:stream/consumers';
import PDFDocument from 'pdfkit';
import { cleanDocument } from './cv-cleaning.js';
import type { CvDocument, CvPdf, CvRemovals } from './cv-document.interface.js';
import { CV_PAGE, MAX_REPORTED_CHARACTERS } from './cv-documents.constants.js';
import { fitCv } from './cv-fit.js';
import type { CvBlock, CvLayout, CvLine, CvTag } from './cv-layout.js';
import type { CvStyle } from './cv-style.js';
import { CvTypesetter } from './cv-typesetter.js';

export interface CvPdfTask {
  document: CvDocument;
  style: CvStyle;
}

type StructureElement = ReturnType<PDFKit.PDFDocument['struct']>;

interface DrawnBlock {
  element: StructureElement;
  tag: CvTag;
  links: Map<string, StructureElement>;
}

function drawLine(
  pdf: PDFKit.PDFDocument,
  { element, tag, links }: DrawnBlock,
  { top, runs }: CvLine,
  { left, height }: { left: number; height: number },
): void {
  let x = left;
  for (const { text, url } of runs) {
    const width = pdf.widthOfString(text);
    let parent = element;
    if (url !== null) {
      let link = links.get(url);
      if (!link) {
        link = pdf.struct('Link');
        element.add(link);
        links.set(url, link);
      }
      parent = link;
    }
    parent.add(pdf.markStructureContent(url === null ? tag : 'Link'));
    pdf.text(text, x, top, { lineBreak: false });
    pdf.endMarkedContent();
    if (url !== null) {
      pdf.link(x, top, width, height, url, {
        structParent: parent,
        Contents: new String(url),
      } as unknown as PDFKit.Mixins.AnnotationOption);
    }
    x += width;
  }
}

function drawCv(
  document: CvDocument,
  { sections, sizes }: CvLayout,
  style: CvStyle,
  typesetter: CvTypesetter,
): Promise<Buffer> {
  const pdf = new PDFDocument({
    size: 'A4',
    margin: 0,
    tagged: true,
    pdfVersion: '1.7',
    lang: document.language,
    displayTitle: true,
    font: typesetter.file('body'),
    info: { Title: `CV – ${document.name}`, Author: document.name },
  });
  const output = buffer(pdf);
  let page = 0;
  const turnTo = (target: number) => {
    while (page < target) {
      pdf.addPage();
      page += 1;
    }
  };
  const drawBlock = (section: StructureElement, block: CvBlock) => {
    const element = pdf.struct(block.tag);
    section.add(element);
    const drawn = { element, tag: block.tag, links: new Map() };
    for (const line of block.lines) {
      turnTo(line.page);
      pdf
        .font(typesetter.file(block.role))
        .fontSize(sizes[block.role])
        .fillColor(style.colors.text);
      drawLine(pdf, drawn, line, {
        left: style.margin,
        height: sizes[block.role] * sizes.lineHeight,
      });
    }
    element.end();
    if (block.rule) {
      turnTo(block.rule.page);
      pdf.markContent('Artifact', { type: 'Layout' });
      pdf
        .moveTo(style.margin, block.rule.top)
        .lineTo(CV_PAGE.width - style.margin, block.rule.top)
        .lineWidth(0.5)
        .stroke(style.colors.rule);
      pdf.endMarkedContent();
    }
  };
  const root = pdf.struct('Document');
  pdf.addStructure(root);
  for (const blocks of sections) {
    const section = pdf.struct('Sect');
    root.add(section);
    for (const block of blocks) {
      drawBlock(section, block);
    }
    section.end();
  }
  root.end();
  pdf.end();
  return output;
}

export async function renderCvPdf({
  document,
  style,
}: CvPdfTask): Promise<CvPdf> {
  const typesetter = await CvTypesetter.load(style.fonts);
  const { document: cleaned, removed } = cleanDocument(document, typesetter);
  const { layout, omissions } = fitCv(cleaned, style, typesetter);
  for (const kind of Object.keys(removed) as (keyof CvRemovals)[]) {
    omissions[kind] += removed[kind];
  }
  const pdf = await drawCv(cleaned, layout, style, typesetter);
  return {
    pdf,
    pages: layout.pages,
    omissions: {
      ...omissions,
      characters: typesetter.lostCharacters.slice(0, MAX_REPORTED_CHARACTERS),
    },
  };
}
