import {
  REPORT_REASONS,
  type ReportReason,
} from '../entities/report.entity.js';

export class CreateReportDto {
  portfolio: string;
  project?: string | null;
  reason: ReportReason;
  message?: string | null;
  email?: string | null;
  turnstileToken?: string;
}

const TARGET = { minLength: 1, maxLength: 200 };

export const CREATE_REPORT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['portfolio', 'reason'],
  properties: {
    portfolio: { type: 'string', ...TARGET },
    project: { type: ['string', 'null'], ...TARGET },
    reason: { type: 'string', enum: REPORT_REASONS },
    message: { type: ['string', 'null'], maxLength: 1000 },
    email: { type: ['string', 'null'], maxLength: 254 },
    turnstileToken: { type: 'string', maxLength: 2048 },
  },
};
