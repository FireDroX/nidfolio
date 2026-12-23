import type { Locale } from '../../portfolios/entities/localized-text.js';
import { EN } from './en.js';
import { FR } from './fr.js';
import { LANDING_EN } from './landing.en.js';
import { LANDING_FR } from './landing.fr.js';
import type { LandingMessages, Messages } from './messages.interface.js';

export const MESSAGES: Record<Locale, Messages> = { fr: FR, en: EN };

export const LANDING_MESSAGES: Record<Locale, LandingMessages> = {
  fr: LANDING_FR,
  en: LANDING_EN,
};

export const LOCALE_NAMES: Record<Locale, string> = {
  fr: 'Français',
  en: 'English',
};
