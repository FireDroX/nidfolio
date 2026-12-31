import type { Project } from '../projects/entities/project.entity.js';
import {
  describeImport,
  isModified,
  removableProjects,
} from './cv-import-version.js';
import type {
  CvImportChanges,
  CvPortfolioState,
} from './cv-import-version.interface.js';

function project(publicId: string, changes: Partial<Project> = {}): Project {
  return {
    publicId,
    name: publicId,
    slug: publicId,
    description: {},
    stack: [],
    contributors: [],
    imageKey: null,
    bundleKey: null,
    ...changes,
  } as Project;
}

function state(changes: Partial<CvPortfolioState> = {}): CvPortfolioState {
  return {
    portfolio: {
      headline: { fr: 'Bonjour' },
      bio: null,
      about: null,
      location: null,
    },
    links: [],
    pathSteps: [],
    skills: [{ category: 'Web', name: 'Old' }],
    projects: [project('existing')],
    ...changes,
  } as CvPortfolioState;
}

const CHANGES: CvImportChanges = {
  skills: [{ category: 'Web', name: 'New' }],
  projects: [project('added')],
};

const AFTER = state({
  skills: [{ category: 'Web', name: 'New' }] as CvPortfolioState['skills'],
  projects: [project('existing'), project('added')],
});

const { content, applied } = describeImport(state(), AFTER, CHANGES);

describe('describeImport', () => {
  it('keeps the previous content of the touched sections only', () => {
    expect(content).toStrictEqual({
      skills: [{ category: 'Web', name: 'Old' }],
    });
    expect(Object.keys(applied)).toEqual(['skills', 'projects']);
    expect(applied.projects).toEqual([
      {
        publicId: 'added',
        hash: expect.stringMatching(/^[a-f0-9]{64}$/) as string,
      },
    ]);
  });

  it('keeps a links section whose chosen links were all there', () => {
    const described = describeImport(state(), state(), {
      links: [],
      projects: [],
    });
    expect(described.content).toStrictEqual({ links: [] });
  });
});

describe('isModified', () => {
  it('is false right after the import, or when only other sections changed', () => {
    expect(isModified(applied, AFTER)).toBe(false);
    expect(
      isModified(applied, {
        ...AFTER,
        portfolio: { ...AFTER.portfolio, location: 'Paris' },
        projects: [
          project('existing', { name: 'Edited' }),
          project('added'),
          project('new'),
        ],
      }),
    ).toBe(false);
  });

  it('is true when a touched section changed', () => {
    expect(isModified(applied, { ...AFTER, skills: [] })).toBe(true);
  });

  it('is true when an added project was edited, not when it was deleted', () => {
    expect(
      isModified(applied, {
        ...AFTER,
        projects: [project('added', { name: 'Edited' })],
      }),
    ).toBe(true);
    expect(isModified(applied, { ...AFTER, projects: [] })).toBe(false);
  });

  it('ignores an edited project that has files, since it is kept', () => {
    expect(
      isModified(applied, {
        ...AFTER,
        projects: [project('added', { name: 'Edited', imageKey: 'key' })],
      }),
    ).toBe(false);
  });
});

describe('removableProjects', () => {
  it('gives the added projects that have no file', () => {
    const projects = [project('existing'), project('added')];
    expect(removableProjects(applied, projects)).toEqual([projects[1]]);
    for (const file of [{ imageKey: 'key' }, { bundleKey: 'key' }]) {
      expect(removableProjects(applied, [project('added', file)])).toEqual([]);
    }
  });
});
