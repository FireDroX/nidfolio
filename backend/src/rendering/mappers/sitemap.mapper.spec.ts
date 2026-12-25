import {
  type DomDocument,
  parseDocument,
} from '../../../test/support/parse-document.js';
import type { PortfolioConfig } from '../theme/theme.interface.js';
import {
  escapeXml,
  type SitemapPortfolio,
  toSitemapEntries,
  toSitemapIndex,
  toUrlset,
} from './sitemap.mapper.js';

const HOSTILE = `r&d<'">`;

function entries({
  config = { version: 1 },
  headline = { fr: 'Bonjour' },
  projectSlugs = ['game'],
}: {
  config?: PortfolioConfig;
  headline?: { fr: string; en?: string };
  projectSlugs?: string[];
} = {}): string[] {
  const source: SitemapPortfolio = {
    site: new URL('https://example.org'),
    portfolio: { username: 'ada', headline, defaultLocale: 'fr' },
    config,
    projectSlugs,
  };
  return toSitemapEntries(source);
}

function parse(xml: string): DomDocument {
  return parseDocument(xml, 'application/xml');
}

function addresses(list: string[]): (string | null)[] {
  return [...parse(toUrlset(list)).getElementsByTagName('loc')].map(
    (element) => element.textContent,
  );
}

describe('toSitemapEntries', () => {
  it('lists the visible pages and projects, never the achievements', () => {
    expect(
      addresses(entries({ config: { version: 1, achievements: true } })),
    ).toEqual(
      ['', '/about', '/projects', '/contact', '/projects/game'].map(
        (path) => `https://example.org/ada${path}`,
      ),
    );
  });

  it('leaves out the hidden pages', () => {
    const config = { version: 1, pages: { about: false, contact: false } };
    expect(addresses(entries({ config: config as PortfolioConfig }))).toEqual(
      ['', '/projects', '/projects/game'].map(
        (path) => `https://example.org/ada${path}`,
      ),
    );
  });

  it('drops the projects with their hidden page', () => {
    const config = { version: 1, pages: { projects: false } };
    expect(addresses(entries({ config: config as PortfolioConfig }))).toEqual(
      ['', '/about', '/contact'].map(
        (path) => `https://example.org/ada${path}`,
      ),
    );
  });

  it('gives no alternate to a portfolio in one language', () => {
    expect(entries()[0]).toBe('<url><loc>https://example.org/ada</loc></url>');
  });

  it('lists each language with every alternate, itself included', () => {
    const [french, english] = entries({
      headline: { fr: 'Bonjour', en: 'Hello' },
    });
    const alternates = [
      '<xhtml:link rel="alternate" hreflang="fr" href="https://example.org/ada"/>',
      '<xhtml:link rel="alternate" hreflang="en" href="https://example.org/ada?lang=en"/>',
    ].join('');
    expect(french).toBe(
      `<url><loc>https://example.org/ada</loc>${alternates}</url>`,
    );
    expect(english).toBe(
      `<url><loc>https://example.org/ada?lang=en</loc>${alternates}</url>`,
    );
  });

  it('stays valid XML with a hostile slug', () => {
    const list = entries({
      headline: { fr: 'Bonjour', en: 'Hello' },
      projectSlugs: [HOSTILE],
    });
    expect(addresses(list).slice(-2)).toEqual([
      `https://example.org/ada/projects/r&d%3C'%22%3E`,
      `https://example.org/ada/projects/r&d%3C'%22%3E?lang=en`,
    ]);
  });
});

describe('sitemap documents', () => {
  it('escapes the five characters of XML', () => {
    expect(escapeXml(HOSTILE)).toBe('r&amp;d&lt;&apos;&quot;&gt;');
  });

  it('writes an empty urlset', () => {
    const { documentElement } = parse(toUrlset([]));
    expect(documentElement.tagName).toBe('urlset');
    expect(documentElement.children).toHaveLength(0);
  });

  it('indexes the files and escapes their addresses', () => {
    const xml = toSitemapIndex([`https://example.org/${HOSTILE}`]);
    expect(xml).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>\n/);
    const document = parse(xml);
    expect(document.documentElement.tagName).toBe('sitemapindex');
    expect(document.getElementsByTagName('loc')[0].textContent).toBe(
      `https://example.org/${HOSTILE}`,
    );
  });
});
