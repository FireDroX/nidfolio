import type { LEGAL_PAGES } from '../rendering.constants.js';
import type {
  ProductPageContext,
  ProductPageTexts,
} from './product-page.interface.js';

export type LegalPage = (typeof LEGAL_PAGES)[number];

export interface LegalDetails {
  appName: string;
  siteHost: string;
  publisher: string;
  contact: string;
  contactUrl: string | null;
  host: string;
  networkProvider: string | null;
  tracksErrors: boolean;
  cvImportModel: string | null;
}

export interface LegalFact {
  label: string;
  text: string;
  url?: string | null;
}

export type LegalBlock =
  | { kind: 'text'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'facts'; facts: LegalFact[] };

export interface LegalSection {
  title: string;
  blocks: LegalBlock[];
}

export interface LegalDocument {
  title: string;
  description: string;
  sections: LegalSection[];
}

export interface LegalTexts extends ProductPageTexts {
  updated_on: string;
  contents_label: string;
  translation_notice: string | null;
}

export interface LegalContext extends ProductPageContext {
  title: string;
  updated_on: string;
  updated_on_label: string;
  document: LegalDocument;
  t: LegalTexts;
}
