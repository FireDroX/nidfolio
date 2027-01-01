import type { LookingFor } from '../../portfolios/entities/portfolio.entity.js';
import type { CvSectionKind } from '../cv-document.interface.js';

export interface CvMessages {
  headings: Record<CvSectionKind, string>;
  separator: string;
  links: {
    linkedin: string;
    github: string;
    website: string;
    portfolio: string;
  };
  technologies: string;
  today: string;
  from: (date: string) => string;
  seeking: (lookingFor: LookingFor, months: number | null) => string;
  availableFrom: (month: string) => string;
  availableNow: string;
}
