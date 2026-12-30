import type { Link } from '../portfolios/entities/link.entity.js';
import type { PathStep } from '../portfolios/entities/path-step.entity.js';
import type { Portfolio } from '../portfolios/entities/portfolio.entity.js';
import type { Skill } from '../portfolios/entities/skill.entity.js';
import type { NewPathStep } from '../portfolios/persistence/path-step.repository.js';
import type { NewLink } from '../portfolios/persistence/portfolio.repository.js';
import type { NewSkill } from '../portfolios/persistence/skill.repository.js';
import type { Project } from '../projects/entities/project.entity.js';
import type { NewProject } from '../projects/persistence/project.repository.js';

export type CvProfileContent = Pick<
  Portfolio,
  'headline' | 'bio' | 'about' | 'location'
>;

export interface CvVersionContent {
  profile?: CvProfileContent;
  links?: NewLink[];
  pathSteps?: NewPathStep[];
  skills?: NewSkill[];
}

export type CvSection = keyof CvVersionContent;

export type CvVersionHashes = Partial<Record<CvSection, string>> & {
  projects: { publicId: string; hash: string }[];
};

export interface CvPortfolioState {
  portfolio: Portfolio;
  links: Link[];
  pathSteps: PathStep[];
  skills: Skill[];
  projects: Project[];
}

export interface CvImportChanges {
  profile?: Partial<CvProfileContent>;
  links?: NewLink[];
  pathSteps?: NewPathStep[];
  skills?: NewSkill[];
  projects: NewProject[];
}
