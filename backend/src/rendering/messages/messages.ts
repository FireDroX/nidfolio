import type { Locale } from '../../portfolios/entities/localized-text.js';
import { EN } from './en.js';
import { FR } from './fr.js';
import { LANDING_EN } from './landing.en.js';
import { LANDING_FR } from './landing.fr.js';
import { LEGAL_EN } from './legal.en.js';
import { LEGAL_FR } from './legal.fr.js';
import type {
  LandingMessages,
  LegalMessages,
  Messages,
  ProductMessages,
} from './messages.interface.js';

export const MESSAGES: Record<Locale, Messages> = { fr: FR, en: EN };

export const LANDING_MESSAGES: Record<Locale, LandingMessages> = {
  fr: LANDING_FR,
  en: LANDING_EN,
};

export const LEGAL_MESSAGES: Record<Locale, LegalMessages> = {
  fr: LEGAL_FR,
  en: LEGAL_EN,
};

export const PRODUCT_MESSAGES: Record<Locale, ProductMessages> = {
  fr: {
    sign_in: 'Se connecter',
    legal_label: 'Informations légales',
    legal_pages: {
      legal: 'Mentions légales',
      privacy: 'Confidentialité',
      terms: 'Conditions d’utilisation',
    },
  },
  en: {
    sign_in: 'Sign in',
    legal_label: 'Legal information',
    legal_pages: {
      legal: 'Legal notice',
      privacy: 'Privacy',
      terms: 'Terms of use',
    },
  },
};

export const LOCALE_NAMES: Record<Locale, string> = {
  fr: 'Français',
  en: 'English',
};
