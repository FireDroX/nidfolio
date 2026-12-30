import type { Project } from '../projects/entities/project.entity.js';
import {
  CV_SECTIONS,
  hashProject,
  hashSection,
  SECTION_CONTENT,
} from './cv-import-sections.js';
import type {
  CvImportChanges,
  CvPortfolioState,
  CvVersionContent,
  CvVersionHashes,
} from './cv-import-version.interface.js';

export function describeImport(
  before: CvPortfolioState,
  after: CvPortfolioState,
  changes: CvImportChanges,
): { content: CvVersionContent; applied: CvVersionHashes } {
  const sections = CV_SECTIONS.filter(
    (section) => changes[section] !== undefined,
  );
  const added = new Set(changes.projects.map(({ publicId }) => publicId));
  return {
    content: Object.fromEntries(
      sections.map((section) => [section, SECTION_CONTENT[section](before)]),
    ),
    applied: {
      ...Object.fromEntries(
        sections.map((section) => [section, hashSection(section, after)]),
      ),
      projects: after.projects
        .filter(({ publicId }) => added.has(publicId))
        .map((project) => ({
          publicId: project.publicId,
          hash: hashProject(project),
        })),
    },
  };
}

export function removableProjects(
  applied: CvVersionHashes,
  projects: Project[],
): Project[] {
  const added = new Set(applied.projects.map(({ publicId }) => publicId));
  return projects.filter(
    ({ publicId, imageKey, bundleKey }) =>
      added.has(publicId) && imageKey === null && bundleKey === null,
  );
}

export function isModified(
  applied: CvVersionHashes,
  state: CvPortfolioState,
): boolean {
  const hashes = new Map(
    applied.projects.map(({ publicId, hash }) => [publicId, hash]),
  );
  return (
    CV_SECTIONS.some(
      (section) =>
        applied[section] !== undefined &&
        applied[section] !== hashSection(section, state),
    ) ||
    removableProjects(applied, state.projects).some(
      (project) => hashProject(project) !== hashes.get(project.publicId),
    )
  );
}
