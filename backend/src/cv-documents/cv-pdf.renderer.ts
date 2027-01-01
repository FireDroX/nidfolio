import { buffer } from 'node:stream/consumers';
import PDFDocument from 'pdfkit';
import { cleanDocument } from './cv-cleaning.js';
import type { CvDocument, CvPdf, CvRemovals } from './cv-document.interface.js';
import { MAX_REPORTED_CHARACTERS } from './cv-documents.constants.js';
import { fitCv } from './cv-fit.js';
import {
  type CvBlock,
  type CvLayout,
  type CvLine,
  type CvShape,
  type CvTag,
  letterSpacing,
} from './cv-layout.js';
import type { CvStyle } from './cv-style.js';
import { CvTypesetter } from './cv-typesetter.js';

export interface CvPdfTask {
  document: CvDocument;
  style: CvStyle;
  reference: CvStyle;
}

type StructureElement = ReturnType<PDFKit.PDFDocument['struct']>;

interface DrawnBlock {
  element: StructureElement;
  tag: CvTag;
  links: Map<string, StructureElement>;
}

interface LineSetting {
  style: CvStyle;
  typesetter: CvTypesetter;
  block: CvBlock;
  size: number;
  height: number;
}

function drawLine(
  pdf: PDFKit.PDFDocument,
  { element, tag, links }: DrawnBlock,
  { top, left, runs }: CvLine,
  { style, typesetter, block: { role }, size, height }: LineSetting,
): void {
  const baseline = top + typesetter.ascent(role) * size;
  const characterSpacing = letterSpacing(style, role, size);
  let x = left;
  for (const { text, url } of runs) {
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
    pdf.fillColor(url === null ? style.colors.text[role] : style.colors.link);
    const start = x;
    for (const segment of typesetter.segments(text, role)) {
      pdf.font(segment.file).text(segment.text, x, baseline, {
        lineBreak: false,
        baseline: 'alphabetic',
        characterSpacing,
      });
      x +=
        pdf.widthOfString(segment.text) +
        characterSpacing * segment.text.length;
    }
    pdf.endMarkedContent();
    if (url !== null) {
      pdf.link(start, top, x - start, height, url, {
        structParent: parent,
        Contents: new String(url),
      } as unknown as PDFKit.Mixins.AnnotationOption);
    }
  }
}

function drawShape(
  pdf: PDFKit.PDFDocument,
  shape: CvShape,
  { colors }: CvStyle,
): void {
  pdf.markContent('Artifact', { type: 'Layout' });
  if (shape.kind === 'band') {
    pdf
      .roundedRect(shape.x, shape.y, shape.width, shape.height, shape.radius)
      .fill(colors.tint);
  } else if (shape.kind === 'box') {
    pdf
      .rect(shape.x, shape.y, shape.width, shape.height)
      .lineWidth(shape.lineWidth)
      .stroke(colors.decoration);
  } else {
    if (shape.dash !== null) {
      pdf.dash(shape.dash, {});
    }
    pdf
      .moveTo(...shape.from)
      .lineTo(...shape.to)
      .lineWidth(shape.lineWidth)
      .stroke(colors.decoration);
    if (shape.dash !== null) {
      pdf.undash();
    }
  }
  pdf.endMarkedContent();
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
    for (const shape of block.shapes) {
      turnTo(shape.page);
      drawShape(pdf, shape, style);
    }
    const size = sizes[block.role];
    const height = size * sizes.lineHeight;
    for (const line of block.lines) {
      turnTo(line.page);
      pdf.font(typesetter.file(block.role)).fontSize(size);
      drawLine(pdf, drawn, line, { style, typesetter, block, size, height });
    }
    element.end();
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
  reference,
}: CvPdfTask): Promise<CvPdf> {
  const typesetter = await CvTypesetter.load(style.fonts);
  const { document: cleaned, removed } = cleanDocument(document, typesetter);
  const { layout, omissions } = fitCv(
    cleaned,
    { style, typesetter },
    {
      style: reference,
      typesetter: await CvTypesetter.load(reference.fonts),
    },
  );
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
