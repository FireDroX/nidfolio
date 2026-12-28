import type { Locale } from '../entities/localized-text.js';
import type { LookingFor } from '../entities/portfolio.entity.js';
import type { LinkDto } from './replace-links.dto.js';

export type TranslatedTextDto = Record<Locale, string | null>;

export class AvailabilityResponseDto {
  lookingFor: LookingFor;
  availableFrom: string | null;
  durationMonths: number | null;
}

export class ProfileResponseDto {
  displayName: string;
  headline: TranslatedTextDto;
  bio: TranslatedTextDto;
  about: TranslatedTextDto;
  location: string | null;
  contactEmail: string | null;
  defaultLocale: Locale;
  availability: AvailabilityResponseDto | null;
  links: LinkDto[];
  hasAvatar: boolean;
}
