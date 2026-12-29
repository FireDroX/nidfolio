import type { Locale } from '../../portfolios/entities/localized-text.js';
import type {
  LandingEntry,
  LandingRepository,
  LandingSample,
} from '../messages/messages.interface.js';
import type {
  ProductPageContext,
  ProductPageTexts,
} from './product-page.interface.js';

export interface LandingExample {
  name: string;
  headline: string;
  avatar_url: string | null;
  url: string;
  address: string;
  locale: Locale;
  template: string;
  frame_url: string;
}

export interface LandingTemplate {
  slug: string;
  label: string;
  url: string;
  current: boolean;
}

export interface LandingOffer {
  max_projects: string;
  templates: number;
  bundle_size: string;
  bundle_note: string;
  paid_note: string;
}

export interface LandingTexts extends ProductPageTexts {
  title: string;
  description: string;
  heading: string;
  intro: string;
  sections_label: string;
  claim_label: string;
  create: string;
  sign_in_note: string;
  username_placeholder: string;
  example_title: string;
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
  game_score_start: string;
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
  free_templates: string;
  faq_title: string;
  faq: { question: string; answer: string }[];
}

export interface LandingContext extends ProductPageContext {
  site_host: string;
  t: LandingTexts;
  sections: { label: string; anchor: string }[];
  samples: (LandingSample & {
    locale: Locale;
    name: string;
    current: boolean;
  })[];
  example: LandingExample | null;
  templates: LandingTemplate[];
  offer: LandingOffer | null;
}
