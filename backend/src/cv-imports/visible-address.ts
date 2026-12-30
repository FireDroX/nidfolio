import { cleanText } from './clean-text.js';

export interface VisibleAddress {
  replace: (text: string, by: (match: string) => string) => string;
  join: (match: string) => string;
}

const SINGLE_BREAK = /(?<!\n)\n(?!\n)/g;

function fold(value: string): string {
  return value.replaceAll('İ', 'i').toLowerCase().replaceAll('ς', 'σ');
}

function occurrences(text: string, needle: string): number[] {
  const fallback = [0];
  for (let index = 1, length = 0; index < needle.length; index += 1) {
    while (length > 0 && needle[index] !== needle[length]) {
      length = fallback[length - 1];
    }
    length += needle[index] === needle[length] ? 1 : 0;
    fallback.push(length);
  }
  const found: number[] = [];
  for (let index = 0, length = 0; index < text.length; index += 1) {
    while (length > 0 && text[index] !== needle[length]) {
      length = fallback[length - 1];
    }
    length += text[index] === needle[length] ? 1 : 0;
    if (length === needle.length) {
      found.push(index - length + 1);
      length = fallback[length - 1];
    }
  }
  return found;
}

function originalIndex(breaks: number[], index: number): number {
  let low = 0;
  let high = breaks.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (breaks[middle] - middle <= index) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return index + low;
}

export function findWritten(
  address: string,
  prefixes: string[],
  before: RegExp,
  after: RegExp,
): VisibleAddress['replace'] {
  const needle = fold(address);
  return (text, by) => {
    const flat = fold(text.replace(SINGLE_BREAK, ''));
    const found = occurrences(flat, needle);
    if (found.length === 0) {
      return text;
    }
    const breaks = [...text.matchAll(SINGLE_BREAK)].map(({ index }) => index);
    let rest = '';
    let done = 0;
    for (const at of found) {
      const start = prefixes
        .filter((prefix) => flat.startsWith(prefix, at - prefix.length))
        .map((prefix) => originalIndex(breaks, at - prefix.length))
        .find((from) => {
          before.lastIndex = from;
          return from >= done && before.test(text);
        });
      if (start === undefined) {
        continue;
      }
      after.lastIndex = originalIndex(breaks, at + needle.length - 1) + 1;
      if (after.exec(text)) {
        rest +=
          text.slice(done, start) + by(text.slice(start, after.lastIndex));
        done = after.lastIndex;
      }
    }
    return rest + text.slice(done);
  };
}

export function unbroken(match: string): string {
  return match.replaceAll('\n', '');
}

export function linkTarget(
  url: string,
  scheme: 'mailto:' | 'tel:',
): string | null {
  if (!url.toLowerCase().startsWith(scheme)) {
    return null;
  }
  const [target] = url.slice(scheme.length).split(/[?;,]/);
  try {
    return cleanText(decodeURIComponent(target));
  } catch {
    return null;
  }
}
