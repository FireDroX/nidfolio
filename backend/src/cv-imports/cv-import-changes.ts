import { LimitReachedException } from '../common/exceptions/portfolios/limit-reached.exception.js';
import { InvalidRequestException } from '../common/exceptions/validation/invalid-request.exception.js';
import type { Plan } from '../plans/entities/plan.entity.js';
import type {
  Locale,
  LocalizedText,
} from '../portfolios/entities/localized-text.js';
import type { NewPathStep } from '../portfolios/persistence/path-step.repository.js';
import type { NewLink } from '../portfolios/persistence/portfolio.repository.js';
import { LINKS_MAX_COUNT } from '../portfolios/profile.constants.js';
import type { NewProject } from '../projects/persistence/project.repository.js';
import { assertProjectPlace } from '../projects/plan-limits.js';
import { toDistinctSlug } from '../projects/project-slug.js';
import { createPublicId } from '../projects/public-id.js';
import { toNewProject } from '../projects/services/owned-projects.service.js';
import type {
  CvImportChanges,
  CvPortfolioState,
  CvProfileContent,
  CvVersionContent,
} from './cv-import-version.interface.js';
import type { CvProfile, CvProposal } from './cv-proposal.interface.js';
import type { ApplyCvImportDto } from './dto/apply-cv-import.dto.js';

function byIndex<T extends { index: number }>(
  entries: T[],
  length: number,
  field: string,
): Map<number, T> {
  const found = new Map<number, T>();
  for (const entry of [...entries].sort((a, b) => a.index - b.index)) {
    if (entry.index >= length || found.has(entry.index)) {
      throw new InvalidRequestException('Invalid field', field);
    }
    found.set(entry.index, entry);
  }
  return found;
}

function inLocale(text: LocalizedText, locale: Locale): LocalizedText {
  return { ...text, [locale]: text[locale] ?? Object.values(text)[0] };
}

function planProfile(
  { headline, bio, about, location }: CvProfile,
  locale: Locale,
): Partial<CvProfileContent> {
  const changes: Partial<CvProfileContent> = {
    ...(headline && { headline: inLocale(headline, locale) }),
    ...(bio && { bio }),
    ...(about && { about }),
    ...(location && { location }),
  };
  if (Object.keys(changes).length === 0) {
    throw new InvalidRequestException('Invalid field', 'replace');
  }
  return changes;
}

function notEmpty<T>(items: T[]): T[] {
  if (items.length === 0) {
    throw new InvalidRequestException('Invalid field', 'replace');
  }
  return items;
}

function planPath(
  { path }: CvProposal,
  places: Map<number, { place: string }>,
  locale: Locale,
): NewPathStep[] {
  return notEmpty(path).map((step, index) => {
    const place = places.get(index)?.place.trim() ?? step.place;
    if (place === null) {
      throw new InvalidRequestException('Missing field', `path.${index}.place`);
    }
    return { ...step, title: inLocale(step.title, locale), place };
  });
}

function planLinks(
  { links }: CvProposal,
  chosen: Iterable<number>,
  current: CvPortfolioState['links'],
): NewLink[] {
  const present = new Set(current.map(({ url }) => url));
  const added = Array.from(chosen, (index) => links[index]).filter(
    ({ url }) => !present.has(url),
  );
  if (current.length + added.length > LINKS_MAX_COUNT) {
    throw new LimitReachedException('links', LINKS_MAX_COUNT, 'links');
  }
  return added;
}

function toProposedProject(
  index: number,
  input: Parameters<typeof toNewProject>[0],
): NewProject {
  try {
    return toNewProject(input, createPublicId(), 'link');
  } catch (error) {
    if (!(error instanceof InvalidRequestException)) {
      throw error;
    }
    const { message, field } = error.getResponse() as {
      message: string;
      field: string;
    };
    throw new InvalidRequestException(message, `projects.${index}.${field}`);
  }
}

function planProjects(
  { projects }: CvProposal,
  chosen: Map<number, { demoUrl?: string }>,
  current: CvPortfolioState['projects'],
  plan: Plan,
): NewProject[] {
  const slugs = new Set(current.map(({ slug }) => slug));
  return Array.from(chosen, ([index, { demoUrl }], position) => {
    const { name, description, type, stack, repoUrl, ...proposed } =
      projects[index];
    const address = demoUrl ?? proposed.demoUrl;
    if (address === null) {
      throw new InvalidRequestException(
        'Missing field',
        `projects.${index}.demoUrl`,
      );
    }
    assertProjectPlace(plan, current.length + position);
    const project = toProposedProject(index, {
      source: 'link',
      name,
      description,
      type,
      stack,
      repoUrl,
      demoUrl: address,
    });
    if (slugs.has(project.slug)) {
      project.slug = toDistinctSlug(project.slug, project.publicId);
    }
    slugs.add(project.slug);
    return project;
  });
}

export function planImport(
  proposal: CvProposal,
  { portfolio, links, projects }: CvPortfolioState,
  plan: Plan,
  { replace = [], ...choices }: ApplyCvImportDto,
): CvImportChanges {
  const chosenLinks = byIndex(
    (choices.links ?? []).map((index) => ({ index })),
    proposal.links.length,
    'links',
  );
  const chosenProjects = byIndex(
    choices.projects ?? [],
    proposal.projects.length,
    'projects',
  );
  const places = byIndex(choices.places ?? [], proposal.path.length, 'places');
  const locale = portfolio.defaultLocale;
  return {
    ...(replace.includes('profile') && {
      profile: planProfile(proposal.profile, locale),
    }),
    ...(chosenLinks.size > 0 && {
      links: planLinks(proposal, chosenLinks.keys(), links),
    }),
    ...(replace.includes('path') && {
      pathSteps: planPath(proposal, places, locale),
    }),
    ...(replace.includes('skills') && { skills: notEmpty(proposal.skills) }),
    projects: planProjects(proposal, chosenProjects, projects, plan),
  };
}

export function planRestore(
  { profile, pathSteps, ...content }: CvVersionContent,
  locale: Locale,
): CvVersionContent {
  return {
    ...content,
    ...(profile && {
      profile: { ...profile, headline: inLocale(profile.headline, locale) },
    }),
    ...(pathSteps && {
      pathSteps: pathSteps.map((step) => ({
        ...step,
        title: inLocale(step.title, locale),
      })),
    }),
  };
}
