import { readProposal } from './cv-proposal.js';

const CV = 'Camille, Lyon, 2024. Lycée Exemple. React. https://example.com';
const LINKS = ['https://example.com'];

function read(answer: object, text = CV, links: string[] = []) {
  return readProposal(JSON.stringify(answer), text, links)!;
}

const step = (fields: object) => ({
  kind: 'education',
  title: { fr: 'Camille' },
  place: 'Lycée Exemple',
  ...fields,
});

const EMPTY = {
  profile: { headline: null, bio: null, about: null, location: null },
  links: [],
  path: [],
  skills: [],
  projects: [],
  toReview: [],
};

describe('readProposal', () => {
  it.each([
    '{}',
    '```json\n{}\n```',
    '  ```\n{}```  ',
    '{"profile":[],"links":{},"path":"x","skills":null,"projects":3}',
    '{"profile":{"headline":"text","location":12},"path":[null,1,"a",[]]}',
    '{"displayName":"Camille","toReview":["profile.bio"]}',
  ])('reads %j as an empty proposal', (answer) => {
    expect(readProposal(answer, CV, [])).toEqual(EMPTY);
  });

  it.each([
    ['null', null],
    ['NULL', null],
    ['SuperExemple, null', 'SuperExemple'],
    ['null, Lyon', 'Lyon'],
    ['Lyon, null, France', 'Lyon, France'],
    ['Lyon | Null; null', 'Lyon'],
    ['Lyon - null', 'Lyon'],
    ['null - null', null],
    ['Lyon (null)', 'Lyon'],
    ['Lyon ( NULL ), France', 'Lyon, France'],
    ['pointeurs null', 'pointeurs null'],
    ['non-null', 'non-null'],
    ['  Lyon  ', 'Lyon'],
    ['Ly\u200bon\u0007', 'Lyon'],
    ['Lyon\r\nFrance\u2028Europe', 'Lyon France Europe'],
    ['Java\tPython', 'Java Python'],
    ['Lyon\r\n\r\nFrance\rEurope', 'Lyon France Europe'],
    ['   ', null],
  ])('reads the text %j as %j', (value, expected) => {
    expect(read({ profile: { location: value } }).profile.location).toBe(
      expected,
    );
  });

  it('stays fast on a very long run of spaces', () => {
    const value = `a${' '.repeat(90_000)}b`;
    expect(read({ profile: { location: value } }).profile.location).toBeNull();
  });

  it('keeps line breaks in long texts only', () => {
    const value = { fr: 'Lyon\r\nLycée\nExemple\u0000', en: 'null' };
    const { profile, path, projects } = read({
      profile: { headline: value, bio: value, about: value },
      path: [step({ title: value, description: value })],
      projects: [{ name: 'React\nLyon', description: value }],
    });
    const lines = { fr: 'Lyon\nLycée\nExemple' };
    const line = { fr: 'Lyon Lycée Exemple' };
    expect(profile).toMatchObject({
      headline: line,
      bio: lines,
      about: lines,
    });
    expect(path[0]).toMatchObject({ title: line, description: lines });
    expect(projects[0]).toMatchObject({
      name: 'React Lyon',
      description: lines,
    });
  });

  it('drops a value over the limit of the API instead of cutting it', () => {
    const fitting = '🚲'.repeat(80);
    expect(read({ profile: { location: fitting } }).profile.location).toBe(
      fitting,
    );
    const over = (length: number) => 'x'.repeat(length + 1);
    const { profile, path, skills, projects } = read({
      profile: {
        location: over(80),
        headline: { fr: over(160), en: 'Short' },
        bio: { fr: over(600) },
        about: { fr: over(5000) },
      },
      path: [
        step({
          place: over(120),
          description: { fr: over(2000) },
          stack: [over(40), 'React'],
        }),
        step({ title: { fr: over(120) } }),
      ],
      skills: [
        { category: over(40), name: 'React' },
        { category: 'Web', name: over(30) },
      ],
      projects: [
        { name: over(120) },
        { name: 'React', description: { fr: over(5000) }, stack: [over(40)] },
      ],
    });
    expect(profile).toEqual({
      headline: { en: 'Short' },
      bio: null,
      about: null,
      location: null,
    });
    expect(path).toHaveLength(1);
    expect(path[0]).toMatchObject({
      place: null,
      description: null,
      stack: ['React'],
    });
    expect(skills).toEqual([]);
    expect(projects).toEqual([
      expect.objectContaining({ name: 'React', description: {}, stack: [] }),
    ]);
  });

  it('caps every list at the count of the API, after dropping bad items', () => {
    const many = <T>(length: number, item: (index: number) => T) =>
      Array.from({ length }, (_, index) => item(index));
    const links = many(15, (index) => `https://example.com/${index}`);
    const proposal = read(
      {
        links: [null, {}, ...links.map((url) => ({ url }))],
        path: [{}, ...many(35, () => step({ stack: many(25, String) }))],
        skills: [{}, ...many(105, (i) => ({ category: 'Web', name: `s${i}` }))],
        projects: [{}, ...many(25, (i) => ({ name: `p${i}` }))],
      },
      CV,
      links,
    );
    expect(proposal.links).toHaveLength(10);
    expect(proposal.path).toHaveLength(30);
    expect(proposal.path[0].stack).toHaveLength(20);
    expect(proposal.skills).toHaveLength(100);
    expect(proposal.projects).toHaveLength(20);
  });

  it('keeps one link per address and one skill per category and name', () => {
    const { links, skills } = read(
      {
        links: [
          { kind: 'website', label: 'First', url: 'https://example.com' },
          { kind: 'other', label: 'Second', url: 'http://www.example.com/' },
        ],
        skills: [
          { category: 'Développement', name: 'React' },
          { category: 'developpement', name: 'REACT' },
          { category: 'Outils', name: 'React' },
          { category: 'Outils' },
          { name: 'React' },
        ],
      },
      CV,
      LINKS,
    );
    expect(links.map(({ label }) => label)).toEqual(['First']);
    expect(skills).toEqual([
      { category: 'Développement', name: 'React' },
      { category: 'Outils', name: 'React' },
    ]);
  });

  it('keeps the first of the skills the database holds as identical', () => {
    const web = (name: string) => ({ category: 'Web', name });
    const spellings = [
      ['C\u0153ur', 'Coeur'],
      ['Stra\u00dfe', 'Strasse'],
      ['\u00c6sir', 'Aesir'],
      ['\u00d8resund', 'Oresund'],
      ['\u00c9cole', 'ecole'],
    ];
    const distinct = [
      'C',
      'C++',
      'C#',
      "Gestion d'\u00e9quipe",
      'Gestion d\u2019\u00e9quipe',
    ].map(web);
    const { skills, toReview } = read({
      skills: [
        ...spellings.flat().map(web),
        ...distinct,
        web('c++'),
        { category: '\u0152uvres', name: 'React' },
        { category: 'Oeuvres', name: 'React' },
      ],
    });
    expect(skills).toEqual([
      ...spellings.map(([first]) => web(first)),
      ...distinct,
      { category: '\u0152uvres', name: 'React' },
    ]);
    expect(toReview).toContain('skills.9.name');
    expect(toReview).not.toContain('skills.10.name');
  });

  it('gives a link a known kind and a label', () => {
    for (const fields of [{}, { kind: 'blog', label: 'x'.repeat(61) }]) {
      const { links } = read(
        { links: [{ url: 'https://example.com', ...fields }] },
        CV,
        LINKS,
      );
      expect(links).toEqual([
        { kind: 'other', label: 'example.com', url: 'https://example.com/' },
      ]);
    }
  });

  it('adds the links of the CV that the model left out, for review', () => {
    const { links, projects, toReview } = read(
      {
        links: [{ kind: 'website', label: 'Site', url: 'camille.example.com' }],
        projects: [
          { name: 'React', repoUrl: 'https://github.com/camille/app' },
        ],
      },
      CV,
      [
        'https://www.linkedin.com/in/camille',
        'https://github.com/camille',
        'https://github.com/camille/app',
        'https://camille.example.com',
        'https://fr.linkedin.com/company/exemple',
        'https://notlinkedin.com/camille',
      ],
    );
    expect(projects[0].repoUrl).toBe('https://github.com/camille/app');
    expect(links).toEqual([
      {
        kind: 'website',
        label: 'Site',
        url: 'https://camille.example.com/',
      },
      {
        kind: 'linkedin',
        label: 'LinkedIn',
        url: 'https://www.linkedin.com/in/camille',
      },
      {
        kind: 'linkedin',
        label: 'LinkedIn',
        url: 'https://fr.linkedin.com/company/exemple',
      },
      { kind: 'github', label: 'GitHub', url: 'https://github.com/camille' },
      {
        kind: 'other',
        label: 'notlinkedin.com',
        url: 'https://notlinkedin.com/camille',
      },
    ]);
    expect(toReview.filter((path) => path.startsWith('links.'))).toEqual([
      'links.1.url',
      'links.2.url',
      'links.3.url',
      'links.4.url',
    ]);
  });

  it('keeps LinkedIn and GitHub when the CV has more links than allowed', () => {
    const sites = Array.from(
      { length: 12 },
      (_, index) => `https://example.com/${index}`,
    );
    const { links } = read({ links: [{ url: 'https://example.com/0' }] }, CV, [
      ...sites,
      'https://github.com/camille',
      'https://linkedin.com/in/camille',
    ]);
    expect(links.map(({ url }) => url)).toEqual([
      'https://example.com/0',
      'https://linkedin.com/in/camille',
      'https://github.com/camille',
      ...sites.slice(1, 8),
    ]);
  });

  it('keeps only steps and projects that can be saved', () => {
    const { path, projects } = read({
      path: [
        step({ kind: 'hobby' }),
        step({ title: null }),
        step({ title: { fr: null, de: 'Camille' } }),
        step({ place: null }),
      ],
      projects: [{ description: { fr: 'React' } }, { name: 'React' }],
    });
    expect(path).toEqual([
      {
        kind: 'education',
        title: { fr: 'Camille' },
        place: null,
        startedOn: null,
        endedOn: null,
        description: null,
        stack: [],
      },
    ]);
    expect(projects).toEqual([
      {
        name: 'React',
        description: {},
        type: null,
        stack: [],
        demoUrl: null,
        repoUrl: null,
      },
    ]);
    expect(
      read({ projects: [{ name: 'React', type: 'library' }] }).projects[0].type,
    ).toBeNull();
  });

  it.each([
    [{ startedOn: '2024-02-30' }, null, null, ['path.0.startedOn']],
    [{ endedOn: 'juin 2024' }, null, null, ['path.0.endedOn']],
    [{ startedOn: 2024 }, null, null, ['path.0.startedOn']],
    [{ startedOn: 'null', endedOn: ' ' }, null, null, []],
    [{ endedOn: '2024-06-01' }, null, '2024-06-01', []],
    [
      { startedOn: '2024-06-01', endedOn: '2024-01-01' },
      '2024-06-01',
      null,
      ['path.0.startedOn', 'path.0.endedOn'],
    ],
  ])('reads the dates %j', (dates, startedOn, endedOn, toReview) => {
    const proposal = read({ path: [step(dates)] });
    expect(proposal.path[0]).toMatchObject({ startedOn, endedOn });
    expect(proposal.toReview).toEqual(toReview);
  });

  it('marks what is not written in the CV, in document order', () => {
    const invented = { fr: 'En 2024', en: 'In 1999' };
    const { toReview } = read({
      projects: [
        { name: 'Ghost', description: invented, stack: ['React', 'Rust'] },
      ],
      skills: [{ category: 'Web', name: 'Rust' }],
      path: [
        step({
          title: { fr: 'Camille', en: 'Camille in 1998' },
          place: 'Lycée Exemple, Paris',
          startedOn: '1997-01-01',
          description: invented,
          stack: ['Rust'],
        }),
      ],
      profile: {
        headline: invented,
        bio: invented,
        about: invented,
        location: 'Paris',
      },
    });
    expect(toReview).toEqual([
      'profile.headline.en',
      'profile.bio.en',
      'profile.about.en',
      'profile.location',
      'path.0.title.en',
      'path.0.place',
      'path.0.startedOn',
      'path.0.description.en',
      'path.0.stack.0',
      'skills.0.name',
      'projects.0.name',
      'projects.0.description.en',
      'projects.0.stack.1',
    ]);
  });

  it('marks a title found in neither language', () => {
    const titles = (title: object) =>
      read({ path: [step({ title })] }).toReview;
    expect(titles({ fr: 'Pilote', en: 'Pilot' })).toEqual(['path.0.title']);
    expect(titles({ fr: 'Pilote', en: 'Camille' })).toEqual([]);
  });

  it('marks a missing next step when the CV asks for something', () => {
    const asking = 'Lycée Exemple. Camille cherche un stage.';
    const review = (path: object[], text = asking) =>
      read({ path }, text).toReview;
    expect(review([])).toEqual(['next']);
    expect(review([step({ kind: 'next', title: null })])).toEqual(['next']);
    expect(review([step({ kind: 'next' })])).toEqual([]);
    expect(review([], CV)).toEqual([]);
  });
});
