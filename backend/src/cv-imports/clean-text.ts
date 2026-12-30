const EXCESS_MARKS = /(\p{M}{30})\p{M}+/gu;
const LINE_BREAKS = /\r\n?|[\u2028\u2029]/g;
const SPACES = /[\t\p{Zs}]/gu;
const ICONS = /\p{Co}/gu;
const INVISIBLE =
  /(?!\n)[\p{C}\p{Variation_Selector}\u034F\u115F\u1160\u3164\uFFA0\u2800\uFFFD]/gu;

export function cleanText(text: string): string {
  return text
    .replace(EXCESS_MARKS, '$1')
    .normalize('NFC')
    .replace(LINE_BREAKS, '\n')
    .replace(SPACES, ' ')
    .replace(ICONS, ' ')
    .replace(INVISIBLE, '')
    .replace(/ {2,}/g, ' ')
    .replace(/^ | $/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
