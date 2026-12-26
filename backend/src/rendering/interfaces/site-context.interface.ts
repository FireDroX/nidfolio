import type { AchievementKey } from '../achievements/achievement-catalog.js';
import type { LinkKind } from '../../portfolios/entities/link.entity.js';
import type { Locale } from '../../portfolios/entities/localized-text.js';
import type { PathStepKind } from '../../portfolios/entities/path-step.entity.js';
import type { LookingFor } from '../../portfolios/entities/portfolio.entity.js';
import type {
  ProjectSource,
  ProjectType,
} from '../../projects/entities/project.entity.js';

export const PAGE_KEYS = ['home', 'about', 'projects', 'contact'] as const;

export type PageKey = (typeof PAGE_KEYS)[number];

export type SitePageKey = PageKey | 'project' | 'achievements';

export interface LocaleOption {
  code: Locale;
  label: string;
  url: string;
  canonical_url: string;
  current: boolean;
}

export interface NavItem {
  key: PageKey;
  label: string;
  url: string;
  current: boolean;
}

export interface PageInfo {
  key: SitePageKey;
  title: string;
  description: string;
  canonical_url: string;
  image_url: string;
  image_width: number;
  image_height: number;
  image_alt: string;
}

export interface ProfileContext {
  name: string;
  headline: string;
  bio: string | null;
  about: string | null;
  avatar_url: string | null;
  location: string | null;
  email: string | null;
}

export interface AvailabilityContext {
  looking_for: LookingFor;
  label: string;
  type_label: string;
  from: string | null;
  from_label: string;
  duration_months: number | null;
  duration_label: string | null;
}

export interface LinkContext {
  kind: LinkKind;
  label: string;
  url: string;
  display_url: string;
  icon: string;
}

export interface PathStepContext {
  kind: PathStepKind;
  kind_label: string;
  title: string;
  place: string;
  started_on: string | null;
  ended_on: string | null;
  period: string | null;
  description: string | null;
  stack: string[];
}

export interface SkillGroupContext {
  category: string;
  items: string[];
}

export interface ProjectSummaryContext {
  slug: string;
  url: string;
  name: string;
  description: string;
  type: ProjectType | null;
  type_label: string | null;
  stack: string[];
  image_url: string | null;
  image_alt: string;
  featured: boolean;
  source: ProjectSource;
  playable: boolean;
  created_on: string;
  date_label: string;
  short_date_label: string;
}

export interface ContributorContext {
  name: string;
  url: string | null;
}

export interface ProjectContext extends ProjectSummaryContext {
  player_url: string | null;
  play_url: string | null;
  player_title: string;
  repo_url: string | null;
  demo_url: string | null;
  contributors: ContributorContext[];
}

export interface AchievementsPageContext {
  total: number;
  items: {
    key: AchievementKey;
    emoji: string;
    name: string;
    hint: string;
  }[];
}

export interface ReportLinkContext {
  url: string;
  label: string;
}

export interface ProductContext {
  name: string;
  url: string;
  label: string;
}

export interface SiteContext {
  base_url: string;
  username: string;
  locale: Locale;
  locales: LocaleOption[];
  t: Record<string, string>;
  nav: NavItem[];
  page: PageInfo;
  profile: ProfileContext;
  availability: AvailabilityContext | null;
  links: LinkContext[];
  path_steps: PathStepContext[];
  skills: SkillGroupContext[];
  projects: ProjectSummaryContext[];
  project: ProjectContext | null;
  achievements: AchievementsPageContext | null;
  report: ReportLinkContext | null;
  product: ProductContext;
}
