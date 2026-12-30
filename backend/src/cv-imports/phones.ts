import { linkTarget, type VisibleAddress } from './visible-address.js';

const DASHES = '\\-\\u2010-\\u2013';
const SEPARATORS = `[ .()${DASHES}]{0,3}`;
const DATES = `0\\d[ .${DASHES}]{1,3}(?:\\d{1,2}[ .${DASHES}]{1,3})?(?:19|20)\\d\\d(?!\\d)`;
const NOT_A_COUNTRY_CODE = `(?![2-689][ .()${DASHES}]|7${SEPARATORS}0)`;
const BRACKET_BEFORE_CODE = '(?:\\((?=(?:\\+ ?|00 ?)\\d{1,3}\\)))?';
const INTERNATIONAL_PREFIX = `${BRACKET_BEFORE_CODE}(?:(?<!\\p{L})\\+ ?${NOT_A_COUNTRY_CODE}|00 ?)`;
const FRENCH_OR_BRITISH = `(?:33|44)${SEPARATORS}(?:\\(?0\\)?${SEPARATORS})?[1-9](?:${SEPARATORS}\\d){8}\\d?(?!\\d)`;
const INTERNATIONAL = `${INTERNATIONAL_PREFIX}(?:1${SEPARATORS}[2-9](?:${SEPARATORS}\\d){9}|${FRENCH_OR_BRITISH}|[2-9](?:${SEPARATORS}\\d){8,14})`;
const AREA = `(?:(?<!\\p{L})1[ ${DASHES}])?[2-9]\\d\\d`;
const DIGITS_OF_A_WORD = '(?:[\\p{L}/°]|\\+ ?)\\d{0,3}';
const AFTER_AN_ISOLATED_NUMBER = `(?<!(?<!${DIGITS_OF_A_WORD})\\d )`;
const AFTER_A_POSTCODE = `(?<=(?<![\\d.${DASHES}])\\d{5} )`;
const BRACKETED = `\\(\\d{3}\\)[ .${DASHES}]?\\d{3}[ .${DASHES}]?\\d{4}`;
const NATIONAL = `(?!\\(?${DATES})\\(?0(?!${SEPARATORS}0)(?:${SEPARATORS}\\d){9}\\d?`;
const SLASHED_FRENCH = '0[1-9](?:/\\d\\d){4}(?!/\\d)';

function phoneNumber(group: string): string {
  const american = `(?<!\\d[.${DASHES}])(?:${AREA}(?<${group}>[.${DASHES}])[1-9]\\d\\d\\k<${group}>\\d{4}|(?:${AFTER_A_POSTCODE}|${AFTER_AN_ISOLATED_NUMBER})${AREA} [1-9]\\d\\d \\d{4})`;
  return `(?:${INTERNATIONAL}|${american}|${BRACKETED}|${SLASHED_FRENCH}|${NATIONAL})(?!\\d)`;
}

const NOT_A_POSTCODE = `(?!0\\d{4}[ .${DASHES}]{1,3}${phoneNumber('next')})`;
const LOOKBEHIND_LENGTH = 7;
export const PHONE = new RegExp(
  `(?<![\\d+])${NOT_A_POSTCODE}${phoneNumber('same')}`,
  'gu',
);
const PHONE_HERE = new RegExp(PHONE.source, 'uy');
const DIGITS = `\\d(?:${SEPARATORS}\\d){0,14}`;
const BROKEN_NUMBER = new RegExp(
  `(?<![\\d+])(?=((?:\\+ ?|\\()?${DIGITS}${SEPARATORS})\\n(${SEPARATORS}${DIGITS})${SEPARATORS}(?![^\\n]))`,
  'g',
);
const YEAR = /(?<!\d)(?:19|20)\d\d(?!\d)/;
const DATE =
  /(?<!\d)(?:(?:0[1-9]|[12]\d|3[01])?(?:0[1-9]|1[0-2]))?(?:19|20)\d\d(?!\d)/;
const ROUND_AMOUNT = /^\+?[1-9]\d{0,2}(?:[ .]\d{3})*[ .]000[ .]?$/;
const GAP = `${SEPARATORS}(?:\\n${SEPARATORS})?`;
const COUNTRY_CODE_ALONE = /^(?:\+ ?|00 ?)[1-9]\d{0,2}$/;
const DIALLABLE = /^\+?[\d .()-]{6,24}$/;
const NATIONAL_LENGTHS: Record<string, number> = {
  '1': 10,
  '33': 9,
  '44': 10,
};

const digitsOf = (value: string) => value.replace(/\D/g, '');
const spread = (digits: string) => [...digits].join(GAP);

function joinLines(number: string): string {
  return number
    .replace(/(?<=[-.\u2010-\u2013])\n|\n(?=[-.)\u2010-\u2013])/g, '')
    .replaceAll('\n', ' ');
}

export function isPhone(value: string): boolean {
  return value.match(PHONE)?.[0] === value;
}

function afterCountryCode(number: string) {
  const [, code, national] =
    /^(?:\+|00)(1|33|44)(.*)$/.exec(
      number.replace('(0)', '').replace(/[ .()\-\u2010-\u2013]/g, ''),
    ) ?? [];
  return code === undefined
    ? null
    : { code, national: code === '1' ? national : national.replace(/^0/, '') };
}

function isBrokenNational(head: string, tail: string): boolean {
  const digits = digitsOf(head + tail);
  return (
    !DATE.test(head) &&
    !DATE.test(tail) &&
    (digitsOf(head).length >= 4 || /[ .()\-\u2010-\u2013]/.test(head + tail)) &&
    (digits.length === 10 || /^0[12378]\d{9}$/.test(digits))
  );
}

function isBrokenNumber(head: string, tail: string, before: string): boolean {
  if (
    YEAR.test(tail) ||
    ROUND_AMOUNT.test(head) ||
    (isPhone(tail) && !COUNTRY_CODE_ALONE.test(head))
  ) {
    return false;
  }
  const number = joinLines(`${head}\n${tail}`);
  PHONE_HERE.lastIndex = before.length;
  if (PHONE_HERE.exec(before + number)?.[0] !== number) {
    return false;
  }
  const coded = afterCountryCode(number);
  if (coded) {
    const expected = NATIONAL_LENGTHS[coded.code];
    const onFirstLine = afterCountryCode(head)?.national.length ?? 0;
    return coded.national.length === expected && onFirstLine < expected;
  }
  if (head.match(PHONE)) {
    return false;
  }
  return !/^\(?0(?!0)/.test(number) || isBrokenNational(head, tail);
}

export function unwrapPhones(text: string): string {
  let rest = '';
  let done = 0;
  for (const match of text.matchAll(BROKEN_NUMBER)) {
    const [, head, tail] = match;
    const before = text.slice(
      Math.max(0, match.index - LOOKBEHIND_LENGTH),
      match.index,
    );
    if (match.index >= done && isBrokenNumber(head, tail, before)) {
      rest += text.slice(done, match.index) + joinLines(`${head}\n${tail}`);
      done = match.index + head.length + 1 + tail.length;
    }
  }
  return rest + text.slice(done);
}

export function linkedPhone(url: string): string | null {
  const number = linkTarget(url, 'tel:');
  return number && DIALLABLE.test(number) ? number : null;
}

function visibleForms(number: string): string {
  const coded = afterCountryCode(number);
  if (!coded || coded.national.length < 9) {
    return `\\+?\\n?${spread(digitsOf(number))}`;
  }
  const digits = spread(coded.code);
  const code = `(?:(?:\\+|00)${GAP}${digits}${GAP}|${digits}${SEPARATORS})?`;
  const trunk = coded.code === '1' ? '' : `(?:0${GAP})?`;
  return code + trunk + spread(coded.national);
}

export function visiblePhone(number: string): VisibleAddress | null {
  if (digitsOf(number).length < 6) {
    return null;
  }
  const pattern = new RegExp(
    `(?<![\\d+])\\(?${visibleForms(number)}(?!\\d)`,
    'g',
  );
  return {
    replace: (text, by) => text.replace(pattern, by),
    join: joinLines,
  };
}
