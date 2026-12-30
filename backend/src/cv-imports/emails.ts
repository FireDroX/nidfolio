import {
  findWritten,
  linkTarget,
  unbroken,
  type VisibleAddress,
} from './visible-address.js';

const WORD = '[\\p{L}\\p{M}\\p{N}._%+-]{1,64}';
const AFTER_HYPHEN = '(?<=[\\p{L}\\p{M}\\p{N}]-)\\n';
const LOCAL = `${WORD}(?:(?:['’]|${AFTER_HYPHEN})${WORD}){0,5}`;
const LABEL = '[\\p{L}\\p{M}\\p{N}-]{1,63}';
const NEXT_LINE = '\\n(?=[\\p{Ll}\\p{N}])';
const FIRST_LABEL = `${LABEL}(?:${NEXT_LINE}${LABEL}){0,2}\\n?`;
const NEXT_LABEL = `${LABEL}(?:${AFTER_HYPHEN}${LABEL}){0,2}`;
const USUAL_ENDINGS = 'com|net|org|edu|info|fr|be|ch|uk|eu';
const FINISHED = `\\.(?:${USUAL_ENDINGS})\\.\\n`;
const COUNTRY_ALONE = '\\p{Ll}{2}(?![^\\n])';
const AFTER_LATER_DOT = `(?:${NEXT_LINE}(?![^\\s/]{0,253}/)(?:(?<!${FINISHED})|(?=${COUNTRY_ALONE})))?`;
const BROKEN_ENDING = [
  'c\\nom',
  'co\\nm',
  'n\\net',
  'ne\\nt',
  'o\\nrg',
  'or\\ng',
  'e\\ndu',
  'ed\\nu',
  'i\\nnfo',
  'in\\nfo',
  'inf\\no',
].join('|');
const ENDING = `(?:(?:${BROKEN_ENDING})(?![^\\n])|\\p{L}{2,24})`;
const WORD_OR_NUMBER = "(?:\\p{Lu}[\\p{L}\\p{M}'’-]{0,63}|[\\d.-]{1,64})\\n";
const USUAL_DOMAIN_LINE = `(?=@(?:${NEXT_LABEL}\\.\\n?){1,8}(?:${BROKEN_ENDING}|${USUAL_ENDINGS})(?![\\p{L}\\p{M}\\p{N}_@-]))`;
const CUT_BEFORE_AT = `(?<![\\p{L}\\p{M}\\p{N}._%+-])(?!${WORD_OR_NUMBER})${LOCAL}\\n${USUAL_DOMAIN_LINE}@${NEXT_LABEL}`;
export const EMAIL = new RegExp(
  `(?:${LOCAL}@[ \\n]?${FIRST_LABEL}|${CUT_BEFORE_AT})\\.(?:${NEXT_LINE})?(?:${NEXT_LABEL}\\.${AFTER_LATER_DOT}){0,7}${ENDING}`,
  'gu',
);

export function emailValue(match: string): string {
  return match.replace(/[ \n]/g, '');
}

export function linkedEmail(url: string): string | null {
  const address = linkTarget(url, 'mailto:');
  return address && !/\s/.test(address) && address.match(EMAIL)?.[0] === address
    ? address
    : null;
}

export function visibleEmail(address: string): VisibleAddress {
  return {
    replace: findWritten(
      address,
      [''],
      /(?<![\p{L}\p{M}\p{N}._%+@-])/uy,
      /(?![\p{L}\p{N}_@-]|\.[\p{L}\p{N}])/uy,
    ),
    join: unbroken,
  };
}
