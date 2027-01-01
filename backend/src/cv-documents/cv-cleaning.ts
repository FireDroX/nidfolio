import type {
  CvContactLine,
  CvDocument,
  CvEntry,
  CvPart,
  CvRemovals,
  CvSection,
} from './cv-document.interface.js';
import type { CvRole } from './cv-style.js';
import type { CvTypesetter } from './cv-typesetter.js';

const REMOVED_ENTRIES = {
  experience: 'experiences',
  education: 'educations',
  projects: 'projects',
} as const;

export function cleanDocument(
  document: CvDocument,
  typesetter: Pick<CvTypesetter, 'clean'>,
): { document: CvDocument; removed: CvRemovals } {
  const removed: CvRemovals = {
    experiences: 0,
    educations: 0,
    projects: 0,
    skillCategories: 0,
    skills: 0,
  };
  const clean = (text: string, role: CvRole = 'body') =>
    typesetter.clean(text, role);
  const cleanAll = (texts: string[]) =>
    texts.map((text) => clean(text)).filter(Boolean);
  const cleanPart = ({ text, url }: CvPart): CvPart => ({
    text: clean(text),
    url,
  });
  const cleanContact = ({ label, parts }: CvContactLine): CvContactLine => ({
    label,
    parts: parts.map(cleanPart).filter((part) => part.text),
  });
  const cleanEntry = (entry: CvEntry): CvEntry => ({
    title: clean(entry.title, 'entryTitle'),
    subtitle: cleanAll(entry.subtitle),
    description: cleanAll(entry.description),
    technologies: cleanAll(entry.technologies),
    link: entry.link && cleanPart(entry.link),
  });
  const cleanSection = (section: CvSection): CvSection[] => {
    const heading = clean(section.heading, 'heading');
    if (section.kind === 'profile') {
      const paragraphs = cleanAll(section.paragraphs);
      return paragraphs.length ? [{ ...section, heading, paragraphs }] : [];
    }
    if (section.kind === 'skills') {
      const categories = section.categories.flatMap(({ name, items }) => {
        const category = { name: clean(name), items: cleanAll(items) };
        if (!category.items.length) {
          removed.skillCategories += 1;
          return [];
        }
        removed.skills += items.length - category.items.length;
        return [category];
      });
      return categories.length ? [{ ...section, heading, categories }] : [];
    }
    const entries = section.entries
      .map(cleanEntry)
      .filter(
        (entry) =>
          entry.title ||
          entry.subtitle.length ||
          entry.description.length ||
          entry.technologies.length ||
          entry.link,
      );
    removed[REMOVED_ENTRIES[section.kind]] +=
      section.entries.length - entries.length;
    return entries.length ? [{ ...section, heading, entries }] : [];
  };
  const cleaned = {
    ...document,
    name: clean(document.name, 'name') || clean(document.username, 'name'),
    jobTitle: clean(document.jobTitle, 'jobTitle'),
    contacts: document.contacts
      .map(cleanContact)
      .filter((line) => line.parts.length),
    availability: document.availability && clean(document.availability),
    sections: document.sections.flatMap(cleanSection),
  };
  return { document: cleaned, removed };
}
