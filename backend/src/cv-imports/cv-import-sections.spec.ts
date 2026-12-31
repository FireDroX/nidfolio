import type { Project } from '../projects/entities/project.entity.js';
import {
  CV_SECTIONS,
  hashProject,
  hashSection,
  SECTION_CONTENT,
} from './cv-import-sections.js';
import type { CvPortfolioState } from './cv-import-version.interface.js';

const STATE = {
  portfolio: {
    id: 1,
    displayName: 'Camille',
    headline: { fr: 'Bonjour', en: 'Hello' },
    bio: null,
    about: { fr: 'À propos' },
    location: 'Lyon',
  },
  links: [
    {
      id: 2,
      position: 0,
      kind: 'github',
      label: 'A',
      url: 'https://a.example',
    },
  ],
  pathSteps: [
    {
      id: 3,
      portfolioId: 1,
      position: 0,
      kind: 'education',
      title: { fr: 'BUT' },
      place: 'Lyon',
      startedOn: '2025-01-01',
      endedOn: null,
      description: null,
      stack: [],
    },
  ],
  skills: [{ id: 4, position: 0, category: 'Web', name: 'Rust' }],
  projects: [],
} as unknown as CvPortfolioState;

const PROJECT = {
  id: 5,
  name: 'Game',
  slug: 'game',
  description: { fr: 'Jeu', en: 'Game' },
  type: 'game',
  stack: [],
  contributors: [],
  repoUrl: null,
  demoUrl: 'https://game.example',
  published: true,
  featured: false,
  source: 'link',
  position: 0,
  imageKey: null,
} as unknown as Project;

describe('the sections of a CV import', () => {
  it('extracts the content of each section without ids or positions', () => {
    expect(
      CV_SECTIONS.map((section) => SECTION_CONTENT[section](STATE)),
    ).toStrictEqual([
      {
        headline: { fr: 'Bonjour', en: 'Hello' },
        bio: null,
        about: { fr: 'À propos' },
        location: 'Lyon',
      },
      [{ kind: 'github', label: 'A', url: 'https://a.example' }],
      [
        {
          kind: 'education',
          title: { fr: 'BUT' },
          place: 'Lyon',
          startedOn: '2025-01-01',
          endedOn: null,
          description: null,
          stack: [],
        },
      ],
      [{ category: 'Web', name: 'Rust' }],
    ]);
  });

  it('hashes a translated text the same whatever the order of its keys', () => {
    const reordered = {
      ...STATE,
      portfolio: {
        ...STATE.portfolio,
        headline: { en: 'Hello', fr: 'Bonjour' },
      },
    };
    expect(hashSection('profile', reordered)).toBe(
      hashSection('profile', STATE),
    );
    expect(hashSection('profile', STATE)).toMatch(/^[a-f0-9]{64}$/);
  });

  it('changes the hash with a value or with the order of the items', () => {
    const two = {
      ...STATE,
      skills: [...STATE.skills, { category: 'Web', name: 'Go' }],
    } as CvPortfolioState;
    const reversed = { ...two, skills: [...two.skills].reverse() };
    expect(hashSection('skills', two)).not.toBe(hashSection('skills', STATE));
    expect(hashSection('skills', reversed)).not.toBe(
      hashSection('skills', two),
    );
  });

  it('ignores what an import does not replace', () => {
    const renamed = {
      ...STATE,
      portfolio: { ...STATE.portfolio, displayName: 'Other' },
    };
    expect(hashSection('profile', renamed)).toBe(hashSection('profile', STATE));
  });

  it('hashes the editable fields of a project only', () => {
    expect(
      hashProject({
        ...PROJECT,
        position: 3,
        description: { en: 'Game', fr: 'Jeu' },
        imageKey: 'key',
      }),
    ).toBe(hashProject(PROJECT));
    for (const changes of [
      { name: 'Other' },
      { slug: 'other' },
      { description: { fr: 'Autre' } },
      { type: null },
      { stack: ['A'] },
      { contributors: ['A'] },
      { repoUrl: 'https://repo.example' },
      { demoUrl: 'https://other.example' },
      { published: false },
      { featured: true },
      { source: 'static' as const },
    ]) {
      expect(hashProject({ ...PROJECT, ...changes })).not.toBe(
        hashProject(PROJECT),
      );
    }
  });
});
