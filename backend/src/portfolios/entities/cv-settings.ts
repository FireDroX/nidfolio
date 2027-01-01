import type { LocalizedText } from './localized-text.js';

export interface CvSettings {
  title: LocalizedText | null;
  phone: string | null;
  projects: string[] | null;
}
