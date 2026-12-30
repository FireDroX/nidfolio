import { cleanText } from './clean-text.js';
import { MAX_CV_LINKS, MAX_LINK_LENGTH } from './cv-imports.constants.js';
import type { CvContents } from './cv-contents.interface.js';
import { EMAIL, emailValue, linkedEmail, visibleEmail } from './emails.js';
import { linkKey, takeLinks, visibleLink, webAddress } from './links.js';
import { linkedPhone, PHONE, unwrapPhones, visiblePhone } from './phones.js';
import type { VisibleAddress } from './visible-address.js';

const present = <T>(value: T | null): value is T => value !== null;

const remove = (text: string, addresses: VisibleAddress[]) =>
  addresses.reduce((rest, { replace }) => replace(rest, () => ''), text);

export function extractContactDetails(
  text: string,
  urls: string[],
): CvContents {
  const links = new Map<string, string>();
  const keep = (link: string) => {
    const key = linkKey(link);
    if (link.length <= MAX_LINK_LENGTH && !links.has(key)) {
      links.set(key, link);
    }
  };

  const annotated = [...new Set(urls)];
  const linked = annotated.map(webAddress).filter(present);
  const emails = annotated.map(linkedEmail).filter(present);
  const phones = annotated.map(linkedPhone).filter(present);
  const pages = linked.map(visibleLink);
  const contacts = [
    ...emails.map(visibleEmail),
    ...phones.map(visiblePhone).filter(present),
  ];

  let rest = [...pages, ...contacts].reduce(
    (joined, { replace, join }) => replace(joined, join),
    text,
  );
  rest = takeLinks(rest, linked, keep);
  linked.forEach(keep);
  rest = remove(rest, pages);

  let email: string | null = null;
  rest = rest.replace(EMAIL, (match) => {
    email ??= emailValue(match);
    return '';
  });

  let phone: string | null = null;
  rest = unwrapPhones(rest).replace(PHONE, (match) => {
    phone ??= match;
    return '';
  });
  rest = remove(rest, contacts);

  return {
    text: cleanText(rest),
    email: email ?? emails[0] ?? null,
    phone: phone ?? phones[0] ?? null,
    links: [...links.values()].slice(0, MAX_CV_LINKS),
  };
}
