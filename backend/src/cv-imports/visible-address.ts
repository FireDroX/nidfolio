import { cleanText } from './clean-text.js';

export interface VisibleAddress {
  pattern: RegExp;
  join: (match: string) => string;
}

export function breakable(value: string): string {
  return Array.from(value, (character) =>
    character.replace(/[\\^$.*+?()[\]{}|/]/, '\\$&'),
  ).join('\\n?');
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
