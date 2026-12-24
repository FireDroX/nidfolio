import { InvalidShareColourException } from '../common/exceptions/images/invalid-share-colour.exception.js';
import {
  SHARE_IMAGE_HEIGHT,
  SHARE_IMAGE_WIDTH,
  SHARE_TEXT_LENGTH,
} from './images.constants.js';
import type { PictureShape, ShareCard } from './share-card.interface.js';
import type { Typeface } from './typeface.js';

const COLOUR = /^#[0-9a-f]{6}$/;
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

const MARGIN = 80;
const PICTURE_GAP = 64;
const BAR_TOP = 72;
const TITLE_TOP = 112;
const BLOCK_GAP = 20;
const TITLE_SIZES = [
  { size: 88, maxLines: 2 },
  { size: 72, maxLines: 3 },
  { size: 64, maxLines: 3 },
  { size: 56, maxLines: 3 },
];
const SUBTITLE = { size: 32, lineHeight: 44, maxLines: 3 };
const AUTHOR = { size: 30, baseline: 516 };
const ADDRESS = { size: 28, baseline: 558 };

export interface PictureFrame {
  left: number;
  top: number;
  width: number;
  height: number;
  radius: number;
}

export const PICTURE_FRAMES: Record<PictureShape, PictureFrame> = {
  circle: { left: 800, top: 155, width: 320, height: 320, radius: 160 },
  thumbnail: { left: 640, top: 165, width: 480, height: 300, radius: 24 },
};

export interface ShareTypefaces {
  title: Typeface;
  author: Typeface;
  text: Typeface;
}

function writePath(fill: string, data: string): string {
  return data ? `<path fill="${fill}" d="${data}"/>` : '';
}

function writeLines(
  face: Typeface,
  lines: string[],
  size: number,
  firstBaseline: number,
  lineHeight: number,
): string {
  return lines
    .map((line, index) =>
      face.outline(line, MARGIN, firstBaseline + index * lineHeight, size),
    )
    .join('');
}

function prepare(face: Typeface, text: string | null): string {
  return face.clean((text ?? '').slice(0, SHARE_TEXT_LENGTH));
}

function fitTitle(face: Typeface, title: string, width: number) {
  let fitted = { size: 0, lines: [] as string[] };
  for (const { size, maxLines } of TITLE_SIZES) {
    const { lines, truncated, splitsWord } = face.wrap(
      title,
      size,
      width,
      maxLines,
    );
    fitted = { size, lines };
    if (!truncated && !splitsWord) {
      break;
    }
  }
  return fitted;
}

export function writeShareImageSvg(
  card: ShareCard,
  faces: ShareTypefaces,
): string {
  if (
    !(Object.values(card.colors) as string[]).every((colour) =>
      COLOUR.test(colour),
    )
  ) {
    throw new InvalidShareColourException();
  }
  const { bg, ink, muted, accent } = card.colors;
  const fullWidth = SHARE_IMAGE_WIDTH - 2 * MARGIN;
  const width = card.picture
    ? PICTURE_FRAMES[card.picture.shape].left - PICTURE_GAP - MARGIN
    : fullWidth;

  const name = prepare(faces.title, card.title);
  const title = fitTitle(
    faces.title,
    LETTER_OR_DIGIT.test(name)
      ? name
      : prepare(faces.title, card.fallbackTitle),
    width,
  );
  const titleLineHeight = Math.round(title.size * 1.12);
  const titlePath = writeLines(
    faces.title,
    title.lines,
    title.size,
    TITLE_TOP + Math.round(title.size * 0.95),
    titleLineHeight,
  );

  const author = faces.author.wrap(
    prepare(faces.author, card.author),
    AUTHOR.size,
    fullWidth,
    1,
  ).lines;
  const address = faces.text.wrap(
    prepare(faces.text, card.address),
    ADDRESS.size,
    fullWidth,
    1,
  ).lines;

  const footerTop = author.length
    ? AUTHOR.baseline - AUTHOR.size
    : ADDRESS.baseline - ADDRESS.size;
  const subtitleTop =
    TITLE_TOP + title.lines.length * titleLineHeight + BLOCK_GAP;
  const subtitle = faces.text.wrap(
    prepare(faces.text, card.subtitle),
    SUBTITLE.size,
    width,
    Math.min(
      SUBTITLE.maxLines,
      Math.floor((footerTop - BLOCK_GAP - subtitleTop) / SUBTITLE.lineHeight),
    ),
  ).lines;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SHARE_IMAGE_WIDTH}" height="${SHARE_IMAGE_HEIGHT}">`,
    `<rect width="${SHARE_IMAGE_WIDTH}" height="${SHARE_IMAGE_HEIGHT}" fill="${bg}"/>`,
    `<rect x="${MARGIN}" y="${BAR_TOP}" width="96" height="10" rx="5" fill="${accent}"/>`,
    writePath(ink, titlePath),
    writePath(
      muted,
      writeLines(
        faces.text,
        subtitle,
        SUBTITLE.size,
        subtitleTop + SUBTITLE.size,
        SUBTITLE.lineHeight,
      ),
    ),
    writePath(
      ink,
      writeLines(faces.author, author, AUTHOR.size, AUTHOR.baseline, 0),
    ),
    writePath(
      muted,
      writeLines(faces.text, address, ADDRESS.size, ADDRESS.baseline, 0),
    ),
    '</svg>',
  ].join('');
}
