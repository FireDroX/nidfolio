import { LimitReachedException } from '../common/exceptions/portfolios/limit-reached.exception.js';
import { ProjectLimitReachedException } from '../common/exceptions/projects/project-limit-reached.exception.js';
import type { Plan } from '../plans/entities/plan.entity.js';
import { planImport, planRestore } from './cv-import-changes.js';
import type { CvPortfolioState } from './cv-import-version.interface.js';
import type { CvProposal } from './cv-proposal.interface.js';
import type { ApplyCvImportDto } from './dto/apply-cv-import.dto.js';

const PROPOSAL: CvProposal = {
  profile: {
    headline: { en: 'Web developer' },
    bio: { fr: 'Nouvelle bio' },
    about: null,
    location: null,
  },
  links: [
    { kind: 'github', label: 'GitHub', url: 'https://github.com/camille' },
    { kind: 'website', label: 'Site', url: 'https://camille.example.com/' },
    { kind: 'other', label: 'Blog', url: 'https://blog.example.com/' },
  ],
  path: [
    {
      kind: 'education',
      title: { fr: 'BUT Informatique' },
      place: 'IUT Lyon 1',
      startedOn: '2025-01-01',
      endedOn: null,
      description: null,
      stack: ['React'],
    },
    {
      kind: 'next',
      title: { en: 'Internship' },
      place: null,
      startedOn: null,
      endedOn: null,
      description: { en: 'Three months' },
      stack: [],
    },
  ],
  skills: [{ category: 'Web', name: 'Rust' }],
  projects: [
    {
      name: 'Game',
      description: { fr: 'Un jeu' },
      type: 'game',
      stack: ['Godot'],
      demoUrl: 'https://game.example.com/',
      repoUrl: 'https://github.com/camille/game',
    },
    {
      name: 'No address',
      description: {},
      type: null,
      stack: [],
      demoUrl: null,
      repoUrl: null,
    },
    {
      name: 'Game',
      description: {},
      type: null,
      stack: [],
      demoUrl: 'https://other.example.com/',
      repoUrl: null,
    },
  ],
  toReview: [],
};

const FREE = { maxProjects: 3 } as Plan;

function state(changes: object = {}): CvPortfolioState {
  return {
    portfolio: { defaultLocale: 'fr' },
    links: [],
    pathSteps: [],
    skills: [],
    projects: [],
    ...changes,
  } as unknown as CvPortfolioState;
}

function plan(
  choices: Omit<ApplyCvImportDto, 'proposalExpiresAt'>,
  current = state(),
  proposal = PROPOSAL,
) {
  return planImport(proposal, current, FREE, {
    proposalExpiresAt: '',
    ...choices,
  });
}

function refusal(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return (error as { getResponse(): unknown }).getResponse();
  }
  return expect.fail('the choices were accepted');
}

describe('planImport', () => {
  it('changes nothing for a section that was not chosen', () => {
    expect(plan({ links: [0] })).toEqual({
      links: [PROPOSAL.links[0]],
      projects: [],
    });
  });

  it('replaces the profile values of the proposal and leaves the others', () => {
    expect(plan({ replace: ['profile'] }).profile).toStrictEqual({
      headline: { fr: 'Web developer', en: 'Web developer' },
      bio: { fr: 'Nouvelle bio' },
    });
  });

  it('keeps the headline as proposed when it has the default language', () => {
    const current = state({ portfolio: { defaultLocale: 'en' } });
    expect(plan({ replace: ['profile'] }, current).profile?.headline).toEqual({
      en: 'Web developer',
    });
  });

  it('orders the steps as proposed, with a typed place and a title in the default language', () => {
    const steps = plan({
      replace: ['path'],
      places: [{ index: 1, place: '  Nantes  ' }],
    }).pathSteps;
    expect(steps).toEqual([
      PROPOSAL.path[0],
      {
        ...PROPOSAL.path[1],
        title: { fr: 'Internship', en: 'Internship' },
        place: 'Nantes',
      },
    ]);
  });

  it('takes the typed place over the proposed one', () => {
    const steps = plan({
      replace: ['path'],
      places: [
        { index: 0, place: 'Elsewhere' },
        { index: 1, place: 'Nantes' },
      ],
    }).pathSteps;
    expect(steps?.[0].place).toBe('Elsewhere');
  });

  it('refuses a step without a place', () => {
    expect(refusal(() => plan({ replace: ['path'] }))).toEqual({
      message: 'Missing field',
      field: 'path.1.place',
    });
  });

  it('replaces the skills', () => {
    expect(plan({ replace: ['skills'] }).skills).toEqual(PROPOSAL.skills);
  });

  it.each(['profile', 'path', 'skills'] as const)(
    'never erases the %s with an empty section',
    (section) => {
      const empty: CvProposal = {
        ...PROPOSAL,
        profile: { headline: null, bio: null, about: null, location: null },
        path: [],
        skills: [],
      };
      expect(
        refusal(() => plan({ replace: [section] }, state(), empty)),
      ).toEqual({ message: 'Invalid field', field: 'replace' });
    },
  );

  it.each([
    ['links', { links: [3] }],
    ['projects', { projects: [{ index: 3 }] }],
    ['projects', { projects: [{ index: 0 }, { index: 0 }] }],
    ['places', { places: [{ index: 2, place: 'Lyon' }] }],
    [
      'places',
      {
        places: [
          { index: 0, place: 'Lyon' },
          { index: 0, place: 'Paris' },
        ],
      },
    ],
  ])('refuses a wrong index in %s: %j', (field, choices) => {
    expect(refusal(() => plan(choices))).toEqual({
      message: 'Invalid field',
      field,
    });
  });

  it('adds only the chosen links that are not there yet, in proposal order', () => {
    const current = state({ links: [{ url: PROPOSAL.links[1].url }] });
    expect(plan({ links: [2, 1, 0] }, current).links).toEqual([
      PROPOSAL.links[0],
      PROPOSAL.links[2],
    ]);
  });

  it('refuses links beyond the limit', () => {
    const current = state({
      links: Array.from({ length: 9 }, (_, index) => ({ url: `${index}` })),
    });
    expect(plan({ links: [0] }, current).links).toHaveLength(1);
    expect(() => plan({ links: [0, 1] }, current)).toThrow(
      LimitReachedException,
    );
  });

  it('creates link projects in proposal order with distinct slugs', () => {
    const current = state({ projects: [{ slug: 'game' }] });
    const [first, second] = plan(
      { projects: [{ index: 2 }, { index: 0 }] },
      current,
    ).projects;
    expect(first).toEqual({
      publicId: expect.stringMatching(/^[a-z0-9]{16}$/) as string,
      slug: `game-${first.publicId.slice(0, 8)}`,
      source: 'link',
      name: 'Game',
      description: { fr: 'Un jeu' },
      type: 'game',
      stack: ['Godot'],
      contributors: [],
      repoUrl: 'https://github.com/camille/game',
      demoUrl: 'https://game.example.com/',
      published: true,
      featured: false,
    });
    expect(second.slug).toBe(`game-${second.publicId.slice(0, 8)}`);
    expect(second.demoUrl).toBe('https://other.example.com/');
  });

  it('gives two projects of the import with the same name their own slug', () => {
    const [first, second] = plan({
      projects: [{ index: 0 }, { index: 2 }],
    }).projects;
    expect(first.slug).toBe('game');
    expect(second.slug).toBe(`game-${second.publicId.slice(0, 8)}`);
  });

  it('takes the typed address over the proposed one', () => {
    const { projects } = plan({
      projects: [
        { index: 0, demoUrl: 'https://typed.example.com/' },
        { index: 1, demoUrl: 'https://second.example.com/' },
      ],
    });
    expect(projects.map(({ demoUrl }) => demoUrl)).toEqual([
      'https://typed.example.com/',
      'https://second.example.com/',
    ]);
  });

  it('refuses a project without an address', () => {
    expect(
      refusal(() => plan({ projects: [{ index: 0 }, { index: 1 }] })),
    ).toEqual({ message: 'Missing field', field: 'projects.1.demoUrl' });
  });

  it.each([
    'http://example.com/',
    'https://a:b@example.com',
    `https://example.com/${'a'.repeat(500)}`,
  ])('names the chosen project whose typed address is %s', (demoUrl) => {
    expect(
      refusal(() => plan({ projects: [{ index: 0 }, { index: 1, demoUrl }] })),
    ).toEqual({ message: 'Invalid field', field: 'projects.1.demoUrl' });
  });

  it('names the chosen project whose repository address is refused', () => {
    const [game, , other] = PROPOSAL.projects;
    const proposal = {
      ...PROPOSAL,
      projects: [game, { ...other, repoUrl: 'http://example.com/' }],
    };
    expect(
      refusal(() =>
        plan({ projects: [{ index: 0 }, { index: 1 }] }, state(), proposal),
      ),
    ).toEqual({ message: 'Invalid field', field: 'projects.1.repoUrl' });
  });

  it('refuses a project beyond the limit of the plan', () => {
    const current = state({ projects: [{ slug: 'a' }, { slug: 'b' }] });
    expect(plan({ projects: [{ index: 0 }] }, current).projects).toHaveLength(
      1,
    );
    expect(() =>
      plan({ projects: [{ index: 0 }, { index: 2 }] }, current),
    ).toThrow(ProjectLimitReachedException);
  });
});

describe('planRestore', () => {
  const content = {
    profile: {
      headline: { fr: 'Accroche' },
      bio: { fr: 'Bio' },
      about: null,
      location: null,
    },
    links: [PROPOSAL.links[0]],
    pathSteps: [
      { ...PROPOSAL.path[0], place: 'Lyon', title: { fr: 'Titre' } },
      {
        ...PROPOSAL.path[0],
        place: 'Lyon',
        title: { fr: 'Titre', en: 'Title' },
      },
    ],
    skills: PROPOSAL.skills,
  };

  it('copies the other language into a headline or a step title without the default one', () => {
    expect(planRestore(content, 'en')).toStrictEqual({
      ...content,
      profile: {
        ...content.profile,
        headline: { fr: 'Accroche', en: 'Accroche' },
      },
      pathSteps: [
        { ...content.pathSteps[0], title: { fr: 'Titre', en: 'Titre' } },
        content.pathSteps[1],
      ],
    });
  });

  it('puts back as it was what has the default language, and adds no section', () => {
    expect(planRestore(content, 'fr')).toStrictEqual(content);
    expect(planRestore({ skills: [] }, 'en')).toStrictEqual({ skills: [] });
  });
});
