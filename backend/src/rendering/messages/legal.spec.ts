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
  cvImportModel: null,
};

const MODEL = '@cf/example/model';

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
      [page, null, false, null],
      [page, 'Exemple Réseau', false, null],
      [page, null, true, null],
      [page, 'Exemple Réseau', true, null],
      [page, null, false, MODEL],
      [page, 'Exemple Réseau', true, MODEL],
    ]),
  )('have the same structure in both languages: %s, %j, %j, %j', (...entry) => {
    const [page, networkProvider, tracksErrors, cvImportModel] = entry;
    const details = {
      ...DETAILS,
      networkProvider,
      tracksErrors,
      cvImportModel,
    };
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

  it.each(LEGAL_PAGES)(
    'speak of CV import only when a model is configured: %s',
    (page) => {
      for (const { documents } of [LEGAL_FR, LEGAL_EN]) {
        const without = JSON.stringify(documents[page](DETAILS));
        const imports = JSON.stringify(
          documents[page]({ ...DETAILS, cvImportModel: MODEL }),
        );
        expect(without).not.toMatch(/Workers AI|Import de CV|CV import/);
        expect(imports.includes('Workers AI')).toBe(page === 'privacy');
        expect(imports.includes(MODEL)).toBe(page === 'privacy');
      }
    },
  );

  it.each([
    [
      'fr',
      LEGAL_FR,
      'et les liens qu’il reconnaît. Une adresse de site écrite sans https:// ni www. peut rester dans le texte envoyé.',
    ],
    [
      'en',
      LEGAL_EN,
      'and the links it recognises. A site address written without https:// or www. can remain in the text sent.',
    ],
  ])(
    'do not claim that CV import removes every link: %s',
    (_, { documents }, statement) => {
      expect(
        JSON.stringify(documents.privacy({ ...DETAILS, cvImportModel: MODEL })),
      ).toContain(statement);
    },
  );

  it.each(LEGAL_PAGES)('never speak of money: %s', (page) => {
    for (const { documents } of [LEGAL_FR, LEGAL_EN]) {
      expect(
        JSON.stringify(
          documents[page]({
            ...DETAILS,
            tracksErrors: true,
            cvImportModel: MODEL,
          }),
        ),
      ).not.toMatch(
        /gratuit|payant|paiement|\bprix\b|\bpro\b|\bfree\b|payment|\bprice|\bpaid\b|commercial/i,
      );
    }
  });
});
