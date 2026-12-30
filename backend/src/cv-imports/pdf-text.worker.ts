import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { parentPort, workerData } from 'node:worker_threads';
import type { PDFPageProxy } from 'pdfjs-dist';
import { getDocument, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs';
import 'pdfjs-dist/legacy/build/pdf.worker.mjs';
import type { TextContent } from 'pdfjs-dist/types/src/display/api.js';
import { cleanText } from './clean-text.js';
import { extractContactDetails } from './contact-details.js';
import type { CvContents } from './cv-contents.interface.js';
import { MIN_CV_LETTERS } from './cv-imports.constants.js';

export interface PdfTextTask {
  path: string;
  maxPages: number;
  maxCharacters: number;
  maxLinkLength: number;
}

type Refusal =
  | { kind: 'too_many_pages' }
  | { kind: 'too_much_text' }
  | { kind: 'unreadable' };

export type PdfTextOutcome = { kind: 'read'; contents: CvContents } | Refusal;

type PdfReading = { kind: 'read'; text: string; urls: string[] } | Refusal;

const MAX_URLS = 100;
const LINK_URL = /^(https?|mailto|tel):/i;
const SMALLEST_TEXT_RATIO = 1 / 300;
const COLUMN_GAP_RATIO = 4;

const assets = dirname(
  createRequire(import.meta.url).resolve('pdfjs-dist/package.json'),
);

async function readPageText(
  page: PDFPageProxy,
  maxCharacters: number,
): Promise<{ text: string; characters: number } | null> {
  const [left, bottom, right, top] = page.view;
  const smallest = Math.min(right - left, top - bottom) * SMALLEST_TEXT_RATIO;
  const stream = page.streamTextContent() as ReadableStream<TextContent>;
  const reader = stream.getReader();
  let text = '';
  let characters = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      return { text, characters };
    }
    for (const item of value.items) {
      if (!('str' in item)) {
        continue;
      }
      characters += item.str.length;
      if (characters > maxCharacters) {
        return null;
      }
      const [, , skew, scale] = item.transform as number[];
      const size = Math.hypot(skew, scale);
      if (item.str.trim() === '' && item.width > COLUMN_GAP_RATIO * size) {
        text += '\n';
      } else if (size >= smallest) {
        text += item.str;
      }
      if (item.hasEOL) {
        text += '\n';
      }
    }
  }
}

async function readLinks(
  page: PDFPageProxy,
  maxLinkLength: number,
): Promise<string[]> {
  const annotations = (await page.getAnnotations()) as {
    subtype?: string;
    url?: string;
  }[];
  return annotations.flatMap(({ subtype, url }) =>
    subtype === 'Link' &&
    url !== undefined &&
    url.length <= maxLinkLength &&
    LINK_URL.test(url)
      ? [url]
      : [],
  );
}

async function readPdfText({
  path,
  maxPages,
  maxCharacters,
  maxLinkLength,
}: PdfTextTask): Promise<PdfReading> {
  const data = new Uint8Array(await readFile(path));
  try {
    const document = await getDocument({
      data,
      verbosity: VerbosityLevel.ERRORS,
      useSystemFonts: false,
      disableFontFace: true,
      enableXfa: false,
      useWasm: false,
      cMapUrl: `${join(assets, 'cmaps')}/`,
      standardFontDataUrl: `${join(assets, 'standard_fonts')}/`,
    }).promise;
    if (document.numPages > maxPages) {
      return { kind: 'too_many_pages' };
    }
    const pages: string[] = [];
    const urls: string[] = [];
    let remaining = maxCharacters;
    for (let number = 1; number <= document.numPages; number += 1) {
      const page = await document.getPage(number);
      const read = await readPageText(page, remaining);
      if (read === null) {
        return { kind: 'too_much_text' };
      }
      remaining -= read.characters;
      pages.push(read.text);
      urls.push(...(await readLinks(page, maxLinkLength)));
    }
    return {
      kind: 'read',
      text: pages.join('\n\n'),
      urls: urls.slice(0, MAX_URLS),
    };
  } catch {
    return { kind: 'unreadable' };
  }
}

function extract(reading: PdfReading): PdfTextOutcome {
  if (reading.kind !== 'read') {
    return reading;
  }
  const text = cleanText(reading.text);
  if ((text.match(/\p{L}/gu)?.length ?? 0) < MIN_CV_LETTERS) {
    return { kind: 'unreadable' };
  }
  return { kind: 'read', contents: extractContactDetails(text, reading.urls) };
}

parentPort!.postMessage(extract(await readPdfText(workerData as PdfTextTask)));
