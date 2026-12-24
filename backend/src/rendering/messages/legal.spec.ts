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
      [page, null],
      [page, 'Exemple Réseau'],
    ]),
  )('have the same structure in both languages: %s, %j', (page, provider) => {
    const details = { ...DETAILS, networkProvider: provider };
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

  it.each(LEGAL_PAGES)('never speak of money: %s', (page) => {
    for (const { documents } of [LEGAL_FR, LEGAL_EN]) {
      expect(JSON.stringify(documents[page](DETAILS))).not.toMatch(
        /gratuit|payant|paiement|\bprix\b|\bpro\b|\bfree\b|payment|\bprice|\bpaid\b|commercial/i,
      );
    }
  });
});
