import type { Locale } from '../../portfolios/entities/localized-text.js';
import { CV_EN } from './en.js';
import { CV_FR } from './fr.js';
import type { CvMessages } from './messages.interface.js';

export const CV_MESSAGES: Record<Locale, CvMessages> = { fr: CV_FR, en: CV_EN };
