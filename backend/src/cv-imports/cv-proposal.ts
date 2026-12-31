import { PATH_DATE_PATTERN } from '../common/variables.global.js';
import { isCalendarDate } from '../portfolios/calendar-date.js';
import { cleanText } from '../portfolios/clean-text.js';
import { PATH_STEP_PROPERTIES } from '../portfolios/dto/create-path-step.dto.js';
import { REPLACE_LINKS_SCHEMA } from '../portfolios/dto/replace-links.dto.js';
import type { LinkKind } from '../portfolios/entities/link.entity.js';
import {
  LOCALES,
  type LocalizedText,
} from '../portfolios/entities/localized-text.js';
import {
  PATH_STEPS_MAX_COUNT,
  SKILL_CATEGORY_MAX_LENGTH,
  SKILL_NAME_MAX_LENGTH,
  SKILLS_MAX_COUNT,
  STEP_DESCRIPTION_MAX_LENGTH,
  STEP_PLACE_MAX_LENGTH,
  STEP_TITLE_MAX_LENGTH,
  TECHNOLOGIES_MAX_COUNT,
  TECHNOLOGY_MAX_LENGTH,
} from '../portfolios/path.constants.js';
import {
  ABOUT_MAX_LENGTH,
  BIO_MAX_LENGTH,
  HEADLINE_MAX_LENGTH,
  LINK_LABEL_MAX_LENGTH,
  LINKS_MAX_COUNT,
  LOCATION_MAX_LENGTH,
} from '../portfolios/profile.constants.js';
import { nullWhenEmpty } from '../portfolios/translated-text.js';
import {
  DESCRIPTION_LENGTH,
  NAME_LENGTH,
} from '../projects/dto/create-project.dto.js';
import type { ProjectType } from '../projects/entities/project.entity.js';
import { PROJECTS_MAX_COUNT } from './cv-imports.constants.js';
import type {
  CvLink,
  CvPathStep,
  CvProject,
  CvProposal,
  CvSkill,
} from './cv-proposal.interface.js';
import { CvSource, fold } from './cv-source.js';
import { removeInvisible } from './visible-text.js';

type RawObject = Record<string, unknown>;

type DateField = 'startedOn' | 'endedOn';

interface ReadStep {
  step: CvPathStep;
  rejectedDates: DateField[];
}

const PROJECT_TYPES: ProjectType[] = ['game', 'webapp', 'tool'];
const LINK_KINDS =
  REPLACE_LINKS_SCHEMA.properties.links.items.properties.kind.enum;
const KNOWN_SITES = [
  { domain: 'linkedin.com', kind: 'linkedin', label: 'LinkedIn' },
  { domain: 'github.com', kind: 'github', label: 'GitHub' },
] as const;
const FOUND_LINK_ORDER: LinkKind[] = ['linkedin', 'github', 'other'];
const DATABASE_LIKE = new Intl.Collator('en', { sensitivity: 'base' });
const QUOTES = /[\p{Quotation_Mark}׳״]/gu;
const NULL_IN_PARENTHESES = /(?<!\s)\s*\(\s*null\s*\)/gi;
const SEGMENT_SEPARATOR = /([,;|]|\s[-–—]\s)/;

function isObject(value: unknown): value is RawObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function oneOf<T>(values: readonly T[], value: unknown): T | null {
  return values.includes(value as T) ? (value as T) : null;
}

function dropNullWords(value: string): string {
  const parts = value.replace(NULL_IN_PARENTHESES, '').split(SEGMENT_SEPARATOR);
  let kept = '';
  for (let index = 0; index < parts.length; index += 2) {
    if (parts[index].trim().toLowerCase() !== 'null') {
      kept += (kept === '' ? '' : parts[index - 1]) + parts[index];
    }
  }
  return kept;
}

function toText(value: unknown, multiline = false): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const visible = removeInvisible(value);
  const lines = multiline ? visible : visible.replace(/\n+/g, ' ');
  return cleanText(dropNullWords(lines));
}

function readText(
  value: unknown,
  maxLength: number,
  multiline = false,
): string | null {
  const text = toText(value, multiline);
  return text !== null && [...text].length <= maxLength ? text : null;
}

function readTranslated(
  value: unknown,
  maxLength: number,
  multiline = false,
): LocalizedText | null {
  if (!isObject(value)) {
    return null;
  }
  const translated: LocalizedText = {};
  for (const locale of LOCALES) {
    const text = readText(value[locale], maxLength, multiline);
    if (text !== null) {
      translated[locale] = text;
    }
  }
  return nullWhenEmpty(translated);
}

function readItems<T>(
  value: unknown,
  read: (item: RawObject) => T | null,
): T[] {
  const items: unknown[] = Array.isArray(value) ? value : [];
  return items.flatMap((item) => (isObject(item) && read(item)) || []);
}

function readStack(value: unknown): string[] {
  const items: unknown[] = Array.isArray(value) ? value : [];
  return items
    .flatMap((item) => readText(item, TECHNOLOGY_MAX_LENGTH) ?? [])
    .slice(0, TECHNOLOGIES_MAX_COUNT);
}

function unique<T>(items: T[], key: (item: T) => string): T[] {
  const found = new Map<string, T>();
  for (const item of items) {
    if (!found.has(key(item))) {
      found.set(key(item), item);
    }
  }
  return [...found.values()];
}

function readLink(item: RawObject, source: CvSource): CvLink | null {
  const url = source.findLink(item.url);
  if (url === null) {
    return null;
  }
  return {
    kind: oneOf(LINK_KINDS, item.kind) ?? 'other',
    label:
      readText(item.label, LINK_LABEL_MAX_LENGTH) ??
      new URL(url).hostname.slice(0, LINK_LABEL_MAX_LENGTH),
    url,
  };
}

function foundLink(url: string): CvLink {
  const host = new URL(url).hostname.replace(/^www\./, '');
  const site = KNOWN_SITES.find(
    ({ domain }) => host === domain || host.endsWith(`.${domain}`),
  );
  return {
    kind: site?.kind ?? 'other',
    label: site?.label ?? host.slice(0, LINK_LABEL_MAX_LENGTH),
    url,
  };
}

function readDate(value: unknown): { date: string | null; rejected: boolean } {
  const text = typeof value === 'string' ? toText(value) : (value ?? null);
  if (text === null) {
    return { date: null, rejected: false };
  }
  return typeof text === 'string' && isCalendarDate(text, PATH_DATE_PATTERN)
    ? { date: text, rejected: false }
    : { date: null, rejected: true };
}

function readStep(item: RawObject): ReadStep | null {
  const kind = oneOf(PATH_STEP_PROPERTIES.kind.enum, item.kind);
  const title = readTranslated(item.title, STEP_TITLE_MAX_LENGTH);
  if (kind === null || title === null) {
    return null;
  }
  const start = readDate(item.startedOn);
  const end = readDate(item.endedOn);
  const isReversed =
    start.date !== null && end.date !== null && end.date < start.date;
  const rejectedDates: DateField[] = [];
  if (start.rejected || isReversed) {
    rejectedDates.push('startedOn');
  }
  if (end.rejected || isReversed) {
    rejectedDates.push('endedOn');
  }
  return {
    step: {
      kind,
      title,
      place: readText(item.place, STEP_PLACE_MAX_LENGTH),
      startedOn: start.date,
      endedOn: isReversed ? null : end.date,
      description: readTranslated(
        item.description,
        STEP_DESCRIPTION_MAX_LENGTH,
        true,
      ),
      stack: readStack(item.stack),
    },
    rejectedDates,
  };
}

function readSkill(item: RawObject): CvSkill | null {
  const category = readText(item.category, SKILL_CATEGORY_MAX_LENGTH);
  const name = readText(item.name, SKILL_NAME_MAX_LENGTH);
  return category === null || name === null ? null : { category, name };
}

function quotesIn(text: string): string {
  return String(text.normalize('NFKC').match(QUOTES));
}

function isSameText(one: string, other: string): boolean {
  return (
    fold(one) === fold(other) ||
    (DATABASE_LIKE.compare(one, other) === 0 &&
      quotesIn(one) === quotesIn(other))
  );
}

function readSkills(value: unknown): CvSkill[] {
  const kept: CvSkill[] = [];
  for (const skill of readItems(value, readSkill)) {
    const isRepeated = kept.some(
      ({ category, name }) =>
        isSameText(category, skill.category) && isSameText(name, skill.name),
    );
    if (!isRepeated && kept.length < SKILLS_MAX_COUNT) {
      kept.push(skill);
    }
  }
  return kept;
}

function readProject(item: RawObject, source: CvSource): CvProject | null {
  const name = readText(item.name, NAME_LENGTH);
  if (name === null) {
    return null;
  }
  return {
    name,
    description:
      readTranslated(item.description, DESCRIPTION_LENGTH, true) ?? {},
    type: oneOf(PROJECT_TYPES, item.type),
    stack: readStack(item.stack),
    demoUrl: source.findLink(item.demoUrl),
    repoUrl: source.findLink(item.repoUrl),
  };
}

function listDoubts(
  { profile, links, path, skills, projects }: Omit<CvProposal, 'toReview'>,
  proposedLinks: number,
  steps: ReadStep[],
  source: CvSource,
): string[] {
  const doubts = new Set<string>();
  const flag = (isDoubtful: boolean, field: string) => {
    if (isDoubtful) {
      doubts.add(field);
    }
  };
  const flagYears = (text: LocalizedText | null, field: string) => {
    for (const locale of LOCALES) {
      flag(!source.mentionsYears(text?.[locale] ?? ''), `${field}.${locale}`);
    }
  };
  const flagStack = (stack: string[], field: string) =>
    stack.forEach((name, index) =>
      flag(!source.mentions(name), `${field}.stack.${index}`),
    );

  flagYears(profile.headline, 'profile.headline');
  flagYears(profile.bio, 'profile.bio');
  flagYears(profile.about, 'profile.about');
  flag(
    profile.location !== null && !source.mentionsParts(profile.location),
    'profile.location',
  );
  links.forEach((_, index) =>
    flag(index >= proposedLinks, `links.${index}.url`),
  );
  path.forEach((step, index) => {
    const field = `path.${index}`;
    flag(
      !Object.values(step.title).some((title) => source.mentionsParts(title)),
      `${field}.title`,
    );
    flagYears(step.title, `${field}.title`);
    flag(
      step.place === null || !source.mentionsParts(step.place),
      `${field}.place`,
    );
    for (const date of ['startedOn', 'endedOn'] as const) {
      flag(
        steps[index].rejectedDates.includes(date) ||
          !source.mentionsYears(step[date] ?? ''),
        `${field}.${date}`,
      );
    }
    flagYears(step.description, `${field}.description`);
    flagStack(step.stack, field);
  });
  flag(source.seeksSomething && !path.some((s) => s.kind === 'next'), 'next');
  skills.forEach(({ name }, index) =>
    flag(!source.mentions(name), `skills.${index}.name`),
  );
  projects.forEach(({ name, description, stack }, index) => {
    const field = `projects.${index}`;
    flag(!source.mentions(name), `${field}.name`);
    flagYears(description, `${field}.description`);
    flagStack(stack, field);
  });
  return [...doubts];
}

function parseAnswer(answer: string): unknown {
  try {
    return JSON.parse(answer.trim().replace(/^```(?:json)?|```$/gi, ''));
  } catch {
    return null;
  }
}

export function readProposal(
  answer: string,
  text: string,
  links: string[],
): CvProposal | null {
  const json = parseAnswer(answer);
  if (!isObject(json)) {
    return null;
  }
  const source = new CvSource(text, links);
  const profile = isObject(json.profile) ? json.profile : {};
  const steps = readItems(json.path, readStep).slice(0, PATH_STEPS_MAX_COUNT);
  const proposedLinks = unique(
    readItems(json.links, (item) => readLink(item, source)),
    ({ url }) => url,
  );
  const projects = readItems(json.projects, (item) =>
    readProject(item, source),
  ).slice(0, PROJECTS_MAX_COUNT);
  const placed = new Set([
    ...proposedLinks.map(({ url }) => url),
    ...projects.flatMap(({ demoUrl, repoUrl }) => [demoUrl, repoUrl]),
  ]);
  const forgottenLinks = source
    .allLinks()
    .filter((url) => !placed.has(url))
    .map(foundLink)
    .sort(
      (one, other) =>
        FOUND_LINK_ORDER.indexOf(one.kind) -
        FOUND_LINK_ORDER.indexOf(other.kind),
    );
  const proposal = {
    profile: {
      headline: readTranslated(profile.headline, HEADLINE_MAX_LENGTH),
      bio: readTranslated(profile.bio, BIO_MAX_LENGTH, true),
      about: readTranslated(profile.about, ABOUT_MAX_LENGTH, true),
      location: readText(profile.location, LOCATION_MAX_LENGTH),
    },
    links: [...proposedLinks, ...forgottenLinks].slice(0, LINKS_MAX_COUNT),
    path: steps.map(({ step }) => step),
    skills: readSkills(json.skills),
    projects,
  };
  return {
    ...proposal,
    toReview: listDoubts(proposal, proposedLinks.length, steps, source),
  };
}
