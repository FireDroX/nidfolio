import type { TemplateResponseDto } from '../../templates/dto/template-response.dto.js';
import type { Locale, LocalizedText } from '../entities/localized-text.js';
import type { PortfolioStatus } from '../entities/portfolio.entity.js';

export class PortfolioResponseDto {
  username: string;
  status: PortfolioStatus;
  suspensionReason: string | null;
  displayName: string;
  headline: LocalizedText;
  defaultLocale: Locale;
  url: string;
  template: TemplateResponseDto;
  config: Record<string, unknown>;
  firstPublishedAt: string | null;
}
