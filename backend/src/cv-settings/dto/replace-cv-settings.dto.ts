import { PUBLIC_ID_PATTERN } from '../../common/variables.global.js';
import { optionalText, translatedText } from '../../portfolios/dto/schemas.js';
import type { TranslatedTextChanges } from '../../portfolios/dto/update-profile.dto.js';
import { HEADLINE_MAX_LENGTH } from '../../portfolios/profile.constants.js';
import {
  CV_PHONE_MAX_LENGTH,
  MAX_CV_PROJECTS,
} from '../cv-settings.constants.js';

export class ReplaceCvSettingsDto {
  title: TranslatedTextChanges;
  phone: string | null;
  projects: string[] | null;
}

export const REPLACE_CV_SETTINGS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'phone', 'projects'],
  properties: {
    title: translatedText(HEADLINE_MAX_LENGTH),
    phone: optionalText(CV_PHONE_MAX_LENGTH),
    projects: {
      type: ['array', 'null'],
      maxItems: MAX_CV_PROJECTS,
      uniqueItems: true,
      items: { type: 'string', pattern: PUBLIC_ID_PATTERN.source },
    },
  },
};
