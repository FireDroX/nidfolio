import type { Locale } from '../../portfolios/entities/localized-text.js';
import type {
  ProductPageContext,
  ProductPageTexts,
} from './product-page.interface.js';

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

export interface LandingTexts extends ProductPageTexts {
  title: string;
  description: string;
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

export interface LandingContext extends ProductPageContext {
  site_host: string;
  t: LandingTexts;
  example: LandingExample | null;
}
