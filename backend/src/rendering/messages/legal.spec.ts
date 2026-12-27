import type {
  LegalDetails,
  LegalDocument,
} from '../interfaces/legal.interface.js';
import { LEGAL_PAGES } from '../rendering.constants.js';
import { LEGAL_EN } from './legal.en.js';
import { LEGAL_FR } from './legal.fr.js';

const DETAILS: LegalDetails = {
  appName: 'Atelier',
  siteHost: 'pages.atelier.test',
  publisher: 'Camille Exemple',
  contact: 'contact@example.org',
  contactUrl: 'mailto:contact@example.org',
  host: 'Exemple Hébergement, Paris, France',
  networkProvider: null,
  tracksErrors: false,
};

function shape({ sections }: LegalDocument) {
  return sections.map(({ blocks }) =>
    blocks.map((block) => {
      switch (block.kind) {
        case 'text':
          return [block.kind];
        case 'list':
          return [block.kind, block.items.length];
        case 'facts':
          return [block.kind, block.facts.map(({ url }) => Boolean(url))];
      }
    }),
  );
}

describe('legal documents', () => {
  it.each(
    LEGAL_PAGES.flatMap((page) => [
      [page, null, false],
      [page, 'Exemple Réseau', false],
      [page, null, true],
      [page, 'Exemple Réseau', true],
    ]),
  )('have the same structure in both languages: %s, %j, %j', (...entry) => {
    const [page, networkProvider, tracksErrors] = entry;
    const details = { ...DETAILS, networkProvider, tracksErrors };
    const french = LEGAL_FR.documents[page](details);
    const english = LEGAL_EN.documents[page](details);
    expect(shape(english)).toEqual(shape(french));
    expect(french.sections.length).toBeGreaterThan(5);
  });

  it.each(LEGAL_PAGES)(
    'name the network provider only when there is one: %s',
    (page) => {
      for (const { documents } of [LEGAL_FR, LEGAL_EN]) {
        const without = JSON.stringify(documents[page](DETAILS));
        const named = JSON.stringify(
          documents[page]({ ...DETAILS, networkProvider: 'Exemple Réseau' }),
        );
        expect(without).not.toContain('Exemple Réseau');
        expect(named.includes('Exemple Réseau')).toBe(page !== 'terms');
      }
    },
  );

  it.each(LEGAL_PAGES)(
    'speak of error tracking only when it is on: %s',
    (page) => {
      for (const { documents } of [LEGAL_FR, LEGAL_EN]) {
        const without = JSON.stringify(documents[page](DETAILS));
        const tracked = JSON.stringify(
          documents[page]({ ...DETAILS, tracksErrors: true }),
        );
        expect(without).not.toMatch(/Bugsink|Discord/);
        expect(/Bugsink.*Discord/.test(tracked)).toBe(page === 'privacy');
      }
    },
  );

  it.each(LEGAL_PAGES)('never speak of money: %s', (page) => {
    for (const { documents } of [LEGAL_FR, LEGAL_EN]) {
      expect(
        JSON.stringify(documents[page]({ ...DETAILS, tracksErrors: true })),
      ).not.toMatch(
        /gratuit|payant|paiement|\bprix\b|\bpro\b|\bfree\b|payment|\bprice|\bpaid\b|commercial/i,
      );
    }
  });
});
