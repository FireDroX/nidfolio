import { LOCALES, type Locale } from '../entities/localized-text.js';
import {
  ABOUT_MAX_LENGTH,
  BIO_MAX_LENGTH,
  CONTACT_EMAIL_MAX_LENGTH,
  DISPLAY_NAME_MAX_LENGTH,
  HEADLINE_MAX_LENGTH,
  LOCATION_MAX_LENGTH,
} from '../profile.constants.js';

export type TranslatedTextChanges = Partial<Record<Locale, string | null>>;

export class UpdateProfileDto {
  displayName?: string;
  headline?: TranslatedTextChanges;
  bio?: TranslatedTextChanges;
  about?: TranslatedTextChanges;
  location?: string | null;
  contactEmail?: string | null;
  defaultLocale?: Locale;
}

function optionalText(maxLength: number) {
  return { type: ['string', 'null'], maxLength };
}

function translatedText(maxLength: number) {
  return {
    type: 'object',
    additionalProperties: false,
    minProperties: 1,
    properties: Object.fromEntries(
      LOCALES.map((locale) => [locale, optionalText(maxLength)]),
    ),
  };
}

export const UPDATE_PROFILE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  minProperties: 1,
  properties: {
    displayName: { type: 'string', maxLength: DISPLAY_NAME_MAX_LENGTH },
    headline: translatedText(HEADLINE_MAX_LENGTH),
    bio: translatedText(BIO_MAX_LENGTH),
    about: translatedText(ABOUT_MAX_LENGTH),
    location: optionalText(LOCATION_MAX_LENGTH),
    contactEmail: optionalText(CONTACT_EMAIL_MAX_LENGTH),
    defaultLocale: { type: 'string', enum: LOCALES },
  },
};
