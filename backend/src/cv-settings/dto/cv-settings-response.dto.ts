import type { TranslatedTextDto } from '../../portfolios/dto/profile-response.dto.js';

export class CvSettingsResponseDto {
  title: TranslatedTextDto;
  phone: string | null;
  projects: string[] | null;
}
