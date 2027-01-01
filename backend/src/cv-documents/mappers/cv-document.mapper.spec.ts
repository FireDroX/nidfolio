import type { Link } from '../../portfolios/entities/link.entity.js';
import type { PathStep } from '../../portfolios/entities/path-step.entity.js';
import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import type { Skill } from '../../portfolios/entities/skill.entity.js';
import type { Project } from '../../projects/entities/project.entity.js';
import type {
  CvDocument,
  CvEntry,
  CvSection,
} from '../cv-document.interface.js';
import { type CvDocumentSource, toCvDocument } from './cv-document.mapper.js';

function portfolio(overrides: Partial<Portfolio> = {}): Portfolio {
  return {
    username: 'camille',
    status: 'published',
    displayName: 'Camille Durand',
    headline: { fr: 'Développeuse', en: 'Developer' },
    bio: null,
    contactEmail: null,
    location: null,
    defaultLocale: 'fr',
    lookingFor: null,
    availableFrom: null,
    durationMonths: null,
    config: {},
    ...overrides,
  } as Portfolio;
}

function step(overrides: Partial<PathStep>): PathStep {
  return {
    kind: 'experience',
    title: { fr: 'Stage' },
    place: 'Lyon',
    startedOn: null,
    endedOn: null,
    description: null,
    stack: [],
    ...overrides,
  } as PathStep;
}

function project(overrides: Partial<Project>): Project {
  return {
    name: 'Projet',
    slug: 'projet',
    published: true,
    description: { fr: 'Un projet' },
    stack: [],
    demoUrl: null,
    repoUrl: null,
    bundleKey: null,
    ...overrides,
  } as Project;
}

function map({
  links = [],
  pathSteps = [],
  skills = [],
  ...overrides
}: Partial<CvDocumentSource> & {
  links?: Partial<Link>[];
  pathSteps?: PathStep[];
  skills?: Partial<Skill>[];
} = {}): CvDocument {
  return toCvDocument({
    portfolio: portfolio(),
    content: {
      links: links as Link[],
      pathSteps,
      skills: skills as Skill[],
    },
    projects: [],
    locale: 'fr',
    title: null,
    phone: null,
    site: new URL('https://portfolios.example'),
    today: '2027-01-01',
    ...overrides,
  });
}

function entries(document: CvDocument, kind: CvSection['kind']): CvEntry[] {
  const section = document.sections.find((item) => item.kind === kind);
  return section && 'entries' in section ? section.entries : [];
}

const contactTexts = (document: CvDocument) =>
  document.contacts.map(({ label, parts }) => [
    label,
    ...parts.map(({ text, url }) => [text, url]),
  ]);

describe('toCvDocument', () => {
  it('gives only the name and the job title for an empty portfolio', () => {
    expect(map({ portfolio: portfolio({ status: 'draft' }) })).toMatchObject({
      name: 'Camille Durand',
      jobTitle: 'Développeuse',
      language: 'fr-FR',
      contacts: [],
      availability: null,
      sections: [],
    });
  });

  it('takes the given title, else the headline, in the asked language or the default one', () => {
    expect(map({ locale: 'en' }).jobTitle).toBe('Developer');
    expect(map({ title: { fr: 'Alternante' }, locale: 'en' }).jobTitle).toBe(
      'Alternante',
    );
    expect(map({ title: {} }).jobTitle).toBe('Développeuse');
    expect(
      map({
        locale: 'en',
        portfolio: portfolio({ bio: { fr: 'Une\n\n  Deux  \r\nTrois' } }),
      }).sections,
    ).toEqual([
      {
        kind: 'profile',
        heading: 'Profile',
        paragraphs: ['Une', 'Deux', 'Trois'],
      },
    ]);
  });

  it('writes the contacts, then one line per https link, by kind then as stored', () => {
    const document = map({
      portfolio: portfolio({
        contactEmail: 'camille@exemple.fr',
        location: 'Lyon',
      }),
      phone: '+33 (0)6 12-34',
      links: [
        { kind: 'website', url: 'https://www.camille.example/' },
        { kind: 'other', url: 'https://fiverr.example/camille' },
        { kind: 'github', url: 'http://github.com/camille' },
        { kind: 'github', url: 'https://github.com/first' },
        { kind: 'github', url: 'https://github.com/second' },
        { kind: 'linkedin', url: 'https://linkedin.com/in/camille' },
      ],
    });
    expect(contactTexts(document)).toEqual([
      [
        null,
        ['camille@exemple.fr', 'mailto:camille@exemple.fr'],
        ['+33 (0)6 12-34', 'tel:+3361234'],
        ['Lyon', null],
      ],
      [
        'LinkedIn',
        ['linkedin.com/in/camille', 'https://linkedin.com/in/camille'],
      ],
      ['GitHub', ['github.com/first', 'https://github.com/first']],
      ['GitHub', ['github.com/second', 'https://github.com/second']],
      ['Site web', ['camille.example', 'https://www.camille.example/']],
      [
        'Portfolio',
        ['portfolios.example/camille', 'https://portfolios.example/camille'],
      ],
    ]);
  });

  it('leaves out an empty phone and does not link one without a digit', () => {
    const draft = portfolio({ status: 'draft' });
    expect(map({ portfolio: draft, phone: '  ' }).contacts).toEqual([]);
    expect(
      contactTexts(map({ portfolio: draft, phone: 'sur demande' })),
    ).toEqual([[null, ['sur demande', null]]]);
  });

  it.each([
    ['+33 (0)6 12 34 56 78', 'tel:+33612345678'],
    ['(+33) (0)6 12 34 56 78', 'tel:+33612345678'],
    ['(0)6 12 34 56 78', 'tel:0612345678'],
    ['06 12 34 56 78', 'tel:0612345678'],
  ])('dials %s as %s, and writes it as typed', (phone, url) => {
    const draft = portfolio({ status: 'draft' });
    expect(contactTexts(map({ portfolio: draft, phone }))).toEqual([
      [null, [phone, url]],
    ]);
  });

  it.each([
    [
      'fr',
      'internship',
      3,
      '2027-03-01',
      'Recherche un stage de 3 mois à partir de mars 2027',
    ],
    [
      'fr',
      'apprenticeship',
      null,
      '2027-04-01',
      'Recherche une alternance à partir d’avril 2027',
    ],
    [
      'fr',
      'job',
      null,
      '2027-08-01',
      'Recherche un emploi à partir d’août 2027',
    ],
    [
      'fr',
      'freelance',
      6,
      '2027-01-01',
      'Recherche des missions freelance de 6 mois, disponible immédiatement',
    ],
    [
      'fr',
      'internship',
      null,
      null,
      'Recherche un stage, disponible immédiatement',
    ],
    [
      'en',
      'internship',
      3,
      '2027-03-01',
      'Looking for a 3-month internship from March 2027',
    ],
    [
      'en',
      'internship',
      8,
      null,
      'Looking for an 8-month internship, available immediately',
    ],
    [
      'en',
      'internship',
      null,
      '2026-12-01',
      'Looking for an internship, available immediately',
    ],
    [
      'en',
      'apprenticeship',
      12,
      null,
      'Looking for a work-study placement for 12 months, available immediately',
    ],
    [
      'en',
      'job',
      1,
      null,
      'Looking for a job for 1 month, available immediately',
    ],
    [
      'en',
      'freelance',
      null,
      '2027-10-01',
      'Looking for freelance work from October 2027',
    ],
  ] as const)(
    'says in %s what is sought (%s, %s months, %s)',
    (locale, lookingFor, durationMonths, availableFrom, expected) => {
      const document = map({
        locale,
        portfolio: portfolio({ lookingFor, durationMonths, availableFrom }),
      });
      expect(document.availability).toBe(expected);
    },
  );

  it('orders the steps from the most recent, without the next ones', () => {
    const titled = (name: string, overrides: Partial<PathStep>) =>
      step({ title: { fr: name }, ...overrides });
    const document = map({
      pathSteps: [
        titled('undated', {}),
        titled('old', { startedOn: '2020-01-01', endedOn: '2021-01-01' }),
        titled('ongoing', { startedOn: '2025-09-01' }),
        titled('next', { kind: 'next', startedOn: '2028-01-01' }),
        titled('recent', { startedOn: '2024-01-01', endedOn: '2026-06-01' }),
        titled('tie A', { startedOn: '2022-01-01', endedOn: '2023-01-01' }),
        titled('later start', {
          startedOn: '2022-06-01',
          endedOn: '2023-01-01',
        }),
        titled('tie B', { startedOn: '2022-01-01', endedOn: '2023-01-01' }),
        titled('end only', { endedOn: '2019-06-01' }),
        titled('school', { kind: 'education', startedOn: '2023-09-01' }),
      ],
    });
    expect(entries(document, 'experience').map(({ title }) => title)).toEqual([
      'ongoing',
      'recent',
      'later start',
      'tie A',
      'tie B',
      'old',
      'end only',
      'undated',
    ]);
    expect(entries(document, 'education').map(({ title }) => title)).toEqual([
      'school',
    ]);
    expect(document.sections.map(({ kind }) => kind)).toEqual([
      'experience',
      'education',
    ]);
  });

  it.each([
    ['fr', '2024-09-01', '2025-06-30', '09/2024 – 06/2025'],
    ['fr', '2026-08-01', '2026-08-31', '08/2026 – 08/2026'],
    ['fr', '2025-09-01', null, "09/2025 – Aujourd'hui"],
    ['en', '2025-09-01', null, '09/2025 – Present'],
    ['fr', '2027-09-01', null, 'À partir de 09/2027'],
    ['en', '2027-09-01', null, 'From 09/2027'],
    ['fr', null, '2025-06-01', '06/2025'],
    ['fr', null, null, null],
  ] as const)(
    'writes the dates in %s from %s to %s',
    (locale, startedOn, endedOn, period) => {
      const document = map({
        locale,
        pathSteps: [step({ startedOn, endedOn })],
      });
      expect(entries(document, 'experience')[0].subtitle).toEqual(
        period ? ['Lyon', period] : ['Lyon'],
      );
    },
  );

  it('gives the published projects one address each', () => {
    const projects = [
      project({
        slug: 'demo',
        demoUrl: 'https://demo.example/',
        bundleKey: 'key',
        repoUrl: 'https://git.example/demo',
      }),
      project({
        slug: 'playable',
        bundleKey: 'key',
        repoUrl: 'https://git.example/playable',
      }),
      project({ slug: 'code', repoUrl: 'https://git.example/code' }),
      project({
        slug: 'insecure',
        demoUrl: 'http://demo.example/',
        repoUrl: 'http://git.example/insecure',
      }),
      project({ slug: 'hidden', published: false }),
    ];
    const links = (overrides: Partial<Portfolio>) =>
      entries(
        map({ portfolio: portfolio(overrides), projects }),
        'projects',
      ).map(({ link }) => link?.url ?? null);

    expect(links({})).toEqual([
      'https://demo.example/',
      'https://portfolios.example/camille/projects/playable',
      'https://git.example/code',
      null,
    ]);
    expect(links({ status: 'draft' })[1]).toBe('https://git.example/playable');
    expect(links({ config: { pages: { projects: false } } })[1]).toBe(
      'https://git.example/playable',
    );
  });

  it('links the portfolio in the language of the CV when it has it', () => {
    const address = (overrides: Partial<Portfolio>) =>
      map({ locale: 'en', portfolio: portfolio(overrides) }).contacts[0]
        .parts[0].url;
    expect(address({})).toBe('https://portfolios.example/camille?lang=en');
    expect(address({ headline: { fr: 'Développeuse' } })).toBe(
      'https://portfolios.example/camille',
    );
  });

  it('groups the skills by category, in their stored order', () => {
    const document = map({
      locale: 'en',
      skills: [
        { category: 'Languages', name: 'C++' },
        { category: 'Tools', name: 'Docker' },
        { category: 'Languages', name: 'C#' },
        { category: 'Tools', name: 'Git' },
      ],
    });
    expect(document.sections).toEqual([
      {
        kind: 'skills',
        heading: 'Skills',
        categories: [
          { name: 'Languages', items: ['C++', 'C#'] },
          { name: 'Tools', items: ['Docker', 'Git'] },
        ],
      },
    ]);
  });
});
