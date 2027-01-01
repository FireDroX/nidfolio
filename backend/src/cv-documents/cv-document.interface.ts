import type { Locale } from '../portfolios/entities/localized-text.js';

export interface CvPart {
  text: string;
  url: string | null;
}

export interface CvContactLine {
  label: string | null;
  parts: CvPart[];
}

export interface CvEntry {
  title: string;
  subtitle: string[];
  description: string[];
  technologies: string[];
  link: CvPart | null;
}

export interface CvSkillCategory {
  name: string;
  items: string[];
}

export type CvEntriesKind = 'experience' | 'education' | 'projects';
export type CvSectionKind = 'profile' | CvEntriesKind | 'skills';

export type CvSection =
  | { kind: 'profile'; heading: string; paragraphs: string[] }
  | { kind: CvEntriesKind; heading: string; entries: CvEntry[] }
  | { kind: 'skills'; heading: string; categories: CvSkillCategory[] };

export interface CvDocument {
  locale: Locale;
  language: string;
  username: string;
  name: string;
  jobTitle: string;
  labels: { separator: string; technologies: string };
  contacts: CvContactLine[];
  availability: string | null;
  sections: CvSection[];
}

export interface CvRemovals {
  experiences: number;
  educations: number;
  projects: number;
  skillCategories: number;
  skills: number;
}

export interface CvOmissions extends CvRemovals {
  shortenedDescriptions: number;
  characters: string[];
}

export interface CvPdf {
  pdf: Buffer;
  pages: number;
  omissions: CvOmissions;
}
