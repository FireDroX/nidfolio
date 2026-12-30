import { EMAIL } from './emails.js';
import { isPhone } from './phones.js';
import {
  findWritten,
  unbroken,
  type VisibleAddress,
} from './visible-address.js';

const LABEL = '[\\p{L}\\p{N}-]{1,63}';
const URL_CHARACTER = '[^\\s<>"«»|•·]';
const KNOWN_HOSTS = [
  'github\\.com',
  'gitlab\\.com',
  'linkedin\\.com',
  'behance\\.net',
  'dribbble\\.com',
].join('|');
const HOST = [
  `www\\.${LABEL}(?:\\.${LABEL}){1,8}`,
  `(?:${LABEL}\\.){0,8}(?:${KNOWN_HOSTS})`,
  `(?:${LABEL}\\.){1,8}github\\.io`,
].join('|');
const LINK = new RegExp(
  `(?<![\\p{L}\\p{N}_@.-])(?:https?://${URL_CHARACTER}{1,40000}|(?:${HOST})(?![\\p{L}\\p{N}_@-]|\\.[\\p{L}\\p{N}])(?::\\d{1,5})?(?:[/?#]${URL_CHARACTER}{0,40000})?)`,
  'giu',
);
const NEXT_LINE = new RegExp(`\\n(${URL_CHARACTER}{1,2048})(?![^\\n])`, 'uy');
const ANOTHER_LINK = new RegExp(
  `^(?:https?://|www\\.|(?:${HOST})(?![\\p{L}\\p{N}_@-]))`,
  'iu',
);
const MISSING_NAME = new RegExp(
  `(?<![\\p{L}\\p{N}-])(?:${KNOWN_HOSTS})/(?:in/)?$`,
  'iu',
);
const PERIOD = /^(?=.*(?:19|20)\d\d)\d{1,4}(?:[./–—-]\d{1,4})+$/;
const CUT_LABEL = '(?:[\\p{Ll}\\p{N}][\\p{L}\\p{N}-]{0,61}-\\n){1,2}';
const NEXT_LABEL = '[\\p{Ll}\\p{N}][\\p{L}\\p{N}-]{0,62}';
const CUT_HOST = new RegExp(
  `(?<![\\p{L}\\p{N}_@.-])(?:(?:https?://|www\\.)(?:${LABEL}\\.){0,8}${CUT_LABEL}${NEXT_LABEL}\\.[\\p{L}\\p{N}]|${CUT_LABEL}${NEXT_LABEL}\\.github\\.io(?![\\p{L}\\p{N}_@-]))`,
  'gu',
);
const LINK_PREFIXES = [
  'https://www.',
  'http://www.',
  'https://',
  'http://',
  'www.',
  '',
];
const MAX_BREAKS = 3;
const TRAILING_PUNCTUATION = new Set(".,;:!?)]}'’");

function trimPunctuation(address: string): string {
  let end = address.length;
  while (end > 0 && TRAILING_PUNCTUATION.has(address[end - 1])) {
    end -= 1;
  }
  return address.slice(0, end);
}

export function webAddress(address: string): string | null {
  const url = URL.parse(address);
  return url &&
    (url.protocol === 'http:' || url.protocol === 'https:') &&
    url.username === '' &&
    url.password === ''
    ? url.href
    : null;
}

function writtenLink(written: string): string | null {
  return webAddress(/^https?:/i.test(written) ? written : `https://${written}`);
}

export function bare(address: string): string {
  return address.replace(/^https?:\/\/(?:www\.)?/i, '').replace(/\/$/, '');
}

export function linkKey(link: string): string {
  return bare(link).toLowerCase();
}

export function visibleLink(link: string): VisibleAddress {
  return {
    replace: findWritten(
      bare(link),
      LINK_PREFIXES,
      /(?<![\p{L}\p{N}_@.-])/uy,
      /(?:\n?\/)?(?![\p{L}\p{N}_/@-]|\.[\p{L}\p{N}])/uy,
    ),
    join: unbroken,
  };
}

function goesOn(address: string, line: string): boolean {
  if (ANOTHER_LINK.test(line)) {
    return false;
  }
  if (line.startsWith('/')) {
    return true;
  }
  if (line.includes('@') || isPhone(trimPunctuation(line))) {
    return false;
  }
  if (/[-_]$/.test(address)) {
    return /^[\p{Ll}\p{N}]/u.test(line);
  }
  return (
    MISSING_NAME.test(address) &&
    /^[\p{Ll}\p{N}]/u.test(line) &&
    !PERIOD.test(line)
  );
}

function wrappedAddress(
  text: string,
  start: number,
  firstLine: string,
  isComplete: (address: string) => boolean,
) {
  let address = firstLine;
  let end = start + firstLine.length;
  for (let breaks = 0; breaks < MAX_BREAKS; breaks += 1) {
    NEXT_LINE.lastIndex = end;
    const line = NEXT_LINE.exec(text)?.[1];
    if (line === undefined || isComplete(address) || !goesOn(address, line)) {
      break;
    }
    address += line;
    end += line.length + 1;
  }
  return { address, end };
}

export function takeLinks(
  written: string,
  linked: string[],
  keep: (link: string) => void,
): string {
  const text = written.replace(CUT_HOST, unbroken);
  const complete = new Set(linked.map(linkKey));
  const isComplete = (address: string) => {
    const link = writtenLink(address);
    return link !== null && complete.has(linkKey(link));
  };
  const emails = [...text.matchAll(EMAIL)];
  let next = 0;
  const partOfEmail = (position: number) => {
    while (
      next < emails.length &&
      emails[next].index + emails[next][0].length <= position
    ) {
      next += 1;
    }
    return next < emails.length && position > emails[next].index;
  };

  let rest = '';
  let done = 0;
  for (const match of text.matchAll(LINK)) {
    if (match.index < done || partOfEmail(match.index)) {
      continue;
    }
    const { address, end } = wrappedAddress(
      text,
      match.index,
      match[0],
      isComplete,
    );
    const visible = trimPunctuation(address);
    const link = writtenLink(visible);
    if (link) {
      keep(link);
    }
    rest += text.slice(done, match.index) + address.slice(visible.length);
    done = end;
  }
  return rest + text.slice(done);
}
