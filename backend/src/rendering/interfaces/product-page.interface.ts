import type { Locale } from '../../portfolios/entities/localized-text.js';

export interface ProductPageTexts {
  skip_to_content: string;
  language_label: string;
  sign_in: string;
  legal_label: string;
}

export interface SharedPage {
  title: string;
  description: string;
  image_url: string;
  image_width: number;
  image_height: number;
  image_alt: string;
}

export interface ProductPageContext {
  locale: Locale;
  app_name: string;
  home_url: string;
  sign_in_url: string;
  canonical_url: string;
  alternates: { hreflang: Locale | 'x-default'; url: string }[];
  languages: { code: Locale; url: string; current: boolean }[];
  legal_links: { label: string; url: string; current: boolean }[];
  share: SharedPage;
  t: ProductPageTexts;
}
