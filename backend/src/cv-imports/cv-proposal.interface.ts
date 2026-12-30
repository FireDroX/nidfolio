import type { LinkKind } from '../portfolios/entities/link.entity.js';
import type { LocalizedText } from '../portfolios/entities/localized-text.js';
import type { PathStepKind } from '../portfolios/entities/path-step.entity.js';
import type { ProjectType } from '../projects/entities/project.entity.js';

export interface CvProfile {
  headline: LocalizedText | null;
  bio: LocalizedText | null;
  about: LocalizedText | null;
  location: string | null;
}

export interface CvLink {
  kind: LinkKind;
  label: string;
  url: string;
}

export interface CvPathStep {
  kind: PathStepKind;
  title: LocalizedText;
  place: string | null;
  startedOn: string | null;
  endedOn: string | null;
  description: LocalizedText | null;
  stack: string[];
}

export interface CvSkill {
  category: string;
  name: string;
}

export interface CvProject {
  name: string;
  description: LocalizedText;
  type: ProjectType | null;
  stack: string[];
  demoUrl: string | null;
  repoUrl: string | null;
}

export interface CvProposal {
  profile: CvProfile;
  links: CvLink[];
  path: CvPathStep[];
  skills: CvSkill[];
  projects: CvProject[];
  toReview: string[];
}
