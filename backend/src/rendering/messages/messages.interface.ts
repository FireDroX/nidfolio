import type { AchievementKey } from '../achievements/achievement-catalog.js';
import type { PathStepKind } from '../../portfolios/entities/path-step.entity.js';
import type { LookingFor } from '../../portfolios/entities/portfolio.entity.js';
import type { ProjectType } from '../../projects/entities/project.entity.js';
import type {
  LegalDetails,
  LegalDocument,
  LegalPage,
} from '../interfaces/legal.interface.js';

export const TEMPLATE_MESSAGE_KEYS = [
  'nav_label',
  'menu',
  'skip_to_content',
  'language_label',
  'available',
  'about_title',
  'about_link',
  'path_title',
  'skills_title',
  'marks',
  'facts_label',
  'fact_school',
  'fact_stack',
  'fact_location',
  'view_projects',
  'all_projects',
  'selected_projects',
  'projects_title',
  'projects_text',
  'projects_empty',
  'playable',
  'project_back',
  'project_about',
  'project_stack',
  'project_contributors',
  'project_demo',
  'project_code',
  'contact_title',
  'contact_text',
  'contact_mail',
  'contact_links',
  'contact_empty',
  'footer_contact',
  'footer_navigation',
  'player_reload',
  'player_fullscreen',
  'player_phone',
  'player_open',
  'player_copy',
  'player_copied',
  'player_copy_failed',
  'terminal_title',
  'terminal_text',
  'terminal_label',
  'terminal_command_label',
  'terminal_hint',
  'terminal_required',
  'terminal_not_found',
  'achievements_label',
  'achievements_title',
  'achievements_text',
  'achievements_progress',
  'achievements_in_progress',
  'achievements_complete',
  'achievements_list_title',
  'achievements_list_text',
  'achievement_hint',
  'achievement_locked',
  'achievement_unlocked',
] as const;

type TemplateMessages = Record<(typeof TEMPLATE_MESSAGE_KEYS)[number], string>;

export interface AchievementText {
  name: string;
  description: string;
  hint: string;
}

export type AchievementMessages = Record<AchievementKey, AchievementText>;

export interface LandingMessages {
  title: (appName: string) => string;
  description: string;
  heading: string;
  intro: string;
  create: string;
  sign_in_note: string;
  registration_closed_note: string;
  username_placeholder: string;
  example_title: (appName: string) => string;
  example_link: string;
  features: { title: string; text: string }[];
}

export interface ProductMessages {
  sign_in: string;
  legal_label: string;
  legal_pages: Record<LegalPage, string>;
}

export interface LegalMessages {
  updated_on: string;
  contents_label: string;
  translation_notice: string | null;
  not_configured: (key: string) => string;
  documents: Record<LegalPage, (details: LegalDetails) => LegalDocument>;
}

export interface Messages extends TemplateMessages {
  achievements: AchievementMessages;
  achievement_found: string;
  nav_home: string;
  nav_about: string;
  nav_projects: string;
  nav_contact: string;
  made_with: (appName: string) => string;
  report_portfolio: string;
  report_project: string;
  share_alt_portfolio: (name: string, headline: string) => string;
  share_alt_project: (project: string, author: string) => string;
  player_title: (name: string) => string;
  play_portfolio: (name: string) => string;
  play_report: string;
  play_script_required: string;
  image_alt: (name: string) => string;
  terminal_total: (count: number) => string;
  project_count: (count: number) => string;
  project_types: Record<ProjectType, string>;
  path_kinds: Record<PathStepKind, string>;
  looking_for: Record<LookingFor, string>;
  since: (date: string) => string;
  from: (date: string) => string;
  until: (date: string) => string;
  now: string;
  months: (count: number) => string;
  not_found_title: string;
  not_found_text: string;
  not_found_home: string;
  not_found_portfolio: string;
  failure_title: string;
  failure_text: string;
}
