import { createHash } from 'node:crypto';
import type { LocalizedText } from '../portfolios/entities/localized-text.js';
import type { Project } from '../projects/entities/project.entity.js';
import type {
  CvPortfolioState,
  CvSection,
  CvVersionContent,
} from './cv-import-version.interface.js';

export const CV_SECTIONS: CvSection[] = [
  'profile',
  'links',
  'pathSteps',
  'skills',
];

export const SECTION_CONTENT: {
  [S in CvSection]: (state: CvPortfolioState) => Required<CvVersionContent>[S];
} = {
  profile: ({ portfolio: { headline, bio, about, location } }) => ({
    headline,
    bio,
    about,
    location,
  }),
  links: ({ links }) =>
    links.map(({ kind, label, url }) => ({ kind, label, url })),
  pathSteps: ({ pathSteps }) =>
    pathSteps.map((step) => ({
      kind: step.kind,
      title: step.title,
      place: step.place,
      startedOn: step.startedOn,
      endedOn: step.endedOn,
      description: step.description,
      stack: step.stack,
    })),
  skills: ({ skills }) =>
    skills.map(({ category, name }) => ({ category, name })),
};

function localized(text: LocalizedText | null): (string | null)[] {
  return [text?.fr ?? null, text?.en ?? null];
}

const CANONICAL: Record<CvSection, (state: CvPortfolioState) => unknown> = {
  profile: ({ portfolio: { headline, bio, about, location } }) => [
    localized(headline),
    localized(bio),
    localized(about),
    location,
  ],
  links: ({ links }) => links.map(({ kind, label, url }) => [kind, label, url]),
  pathSteps: ({ pathSteps }) =>
    pathSteps.map((step) => [
      step.kind,
      localized(step.title),
      step.place,
      step.startedOn,
      step.endedOn,
      localized(step.description),
      step.stack,
    ]),
  skills: ({ skills }) => skills.map(({ category, name }) => [category, name]),
};

function sha256(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

export function hashSection(
  section: CvSection,
  state: CvPortfolioState,
): string {
  return sha256(CANONICAL[section](state));
}

export function hashProject(project: Project): string {
  return sha256([
    project.name,
    project.slug,
    localized(project.description),
    project.type,
    project.stack,
    project.contributors,
    project.repoUrl,
    project.demoUrl,
    project.published,
    project.featured,
    project.source,
  ]);
}
