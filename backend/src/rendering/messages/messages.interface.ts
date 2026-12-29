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

export interface LandingSample {
  headline: string;
  intro: string;
}

export interface LandingEntry {
  title: string;
  text: string;
}

export interface LandingRepository {
  name: string;
  language: string;
}

export interface LandingMessages {
  title: (appName: string) => string;
  description: string;
  heading: string;
  intro: string;
  sections_label: string;
  section_example: string;
  section_play: string;
  section_publish: string;
  section_free: string;
  claim_label: string;
  create: string;
  sign_in_note: string;
  registration_closed_note: string;
  username_placeholder: string;
  example_title: (appName: string) => string;
  example_link: string;
  example_hint: string;
  frame_title: string;
  templates_label: string;
  device_label: string;
  device_desktop: string;
  device_phone: string;
  play_title: string;
  play_text: string;
  play_try: string;
  game_label: string;
  game_score: string;
  game_play: string;
  game_pause: string;
  game_full: string;
  import_title: string;
  import_text: string;
  import_legend: string;
  import_button: string;
  import_one: string;
  import_many: string;
  import_empty: string;
  import_created: string;
  repositories: LandingRepository[];
  languages_title: string;
  languages_text: string;
  languages_label: string;
  sample: LandingSample;
  share_title: string;
  share_text: string;
  share_message: string;
  share_caption: string;
  steps_title: string;
  steps: LandingEntry[];
  free_title: string;
  free_projects: string;
  free_unlimited: string;
  free_templates: string;
  free_bundle: (total: string) => string;
  size_unit: string;
  paid_note: (templates: string[]) => string;
  faq_title: string;
  faq: { question: string; answer: string }[];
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
