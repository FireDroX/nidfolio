import { isWebAddress } from '../projects/web-address.js';
import { removeInvisible } from './visible-text.js';

const ELISION = /(?<![\p{L}\p{N}])(?:qu|[cdjlmnst])['’]/giu;
const SEPARATOR = /[,·|()]|\s[-–—]\s/u;
const YEAR = /(?<!\d)(?:19|20)\d{2}(?!\d)/g;
const SEEKING =
  /(?:chercher?|trouver)\s+(?:\p{L}+ment\s+)?(?:une?|mon|des)(?!\p{L})|looking\s+for|seeking/iu;
const SEEKING_PLACEMENT =
  /(?<!de\s)recherche\s+(?:d['’](?:une?\s+)?|de\s+)?(?:stage|alternance|apprentissage|emploi)/iu;
const SCHEME = /^[a-z][a-z\d+.-]*:(?!\d)/i;

export function fold(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

function toWords(text: string): string {
  const words = fold(text.replace(ELISION, ''))
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
    .trim();
  return ` ${words} `;
}

function parseAddress(address: string): URL | null {
  const url = URL.parse(SCHEME.test(address) ? address : `https://${address}`);
  return url !== null &&
    (url.protocol === 'https:' || url.protocol === 'http:') &&
    !url.username &&
    !url.password
    ? url
    : null;
}

function addressKey({ hostname, port, pathname, search, hash }: URL): string {
  const host = hostname.replace(/^www\./, '');
  return `${host}:${port}${pathname.replace(/\/$/, '')}${search}${hash}`;
}

export class CvSource {
  readonly seeksSomething: boolean;
  private readonly words: string;
  private readonly years: ReadonlySet<string>;
  private readonly links = new Map<string, string>();

  constructor(text: string, links: string[]) {
    const visible = removeInvisible(text);
    this.words = toWords(visible);
    this.years = new Set(visible.match(YEAR));
    this.seeksSomething =
      SEEKING.test(visible) || SEEKING_PLACEMENT.test(visible);
    for (const link of links) {
      const url = parseAddress(link.trim());
      if (url === null) {
        continue;
      }
      const key = addressKey(url);
      url.protocol = 'https:';
      if (!this.links.has(key) && isWebAddress(url.href)) {
        this.links.set(key, url.href);
      }
    }
  }

  allLinks(): string[] {
    return [...this.links.values()];
  }

  mentions(name: string): boolean {
    const words = toWords(name);
    return words.trim() !== '' && this.words.includes(words);
  }

  mentionsParts(value: string): boolean {
    const parts = value
      .split(SEPARATOR)
      .filter((part) => toWords(part).trim() !== '');
    return parts.length > 0 && parts.every((part) => this.mentions(part));
  }

  mentionsYears(text: string): boolean {
    return (text.match(YEAR) ?? []).every((year) => this.years.has(year));
  }

  findLink(address: unknown): string | null {
    const url =
      typeof address === 'string' ? parseAddress(address.trim()) : null;
    return url === null ? null : (this.links.get(addressKey(url)) ?? null);
  }
}
