import {
  LOCALES,
  type Locale,
} from '../../portfolios/entities/localized-text.js';

export class CvPdfQueryDto {
  lang: Locale;
}

export const CV_PDF_QUERY_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['lang'],
  properties: {
    lang: { type: 'string', enum: LOCALES },
  },
};
