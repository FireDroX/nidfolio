import type { Locale } from '../../portfolios/entities/localized-text.js';
import { EN } from './en.js';
import { FR } from './fr.js';
import type { Messages } from './messages.interface.js';

export const MESSAGES: Record<Locale, Messages> = { fr: FR, en: EN };

export const LOCALE_NAMES: Record<Locale, string> = {
  fr: 'Français',
  en: 'English',
};
