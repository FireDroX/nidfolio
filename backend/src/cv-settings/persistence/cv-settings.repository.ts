import type { CvSettings } from '../../portfolios/entities/cv-settings.js';

export interface CvSettingsRepository {
  find(portfolioId: number): Promise<CvSettings | null>;
  save(portfolioId: number, settings: CvSettings): Promise<void>;
}
