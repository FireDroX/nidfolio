import type { Locale } from '../../portfolios/entities/localized-text.js';

export interface LandingProject {
  name: string;
  type_label: string | null;
  image_url: string | null;
  url: string;
  playable: boolean;
}

export interface LandingExample {
  name: string;
  headline: string;
  avatar_url: string | null;
  url: string;
  address: string;
  locale: Locale;
  projects: LandingProject[];
}

export interface LandingTexts {
  title: string;
  description: string;
  skip_to_content: string;
  language_label: string;
  sign_in: string;
  heading: string;
  intro: string;
  create: string;
  sign_in_note: string;
  username_placeholder: string;
  example_title: string;
  example_link: string;
  playable: string;
  features: { title: string; text: string }[];
}

export interface LandingContext {
  locale: Locale;
  app_name: string;
  site_host: string;
  home_url: string;
  sign_in_url: string;
  canonical_url: string;
  alternates: { hreflang: Locale | 'x-default'; url: string }[];
  languages: { code: Locale; url: string; current: boolean }[];
  t: LandingTexts;
  example: LandingExample | null;
}
