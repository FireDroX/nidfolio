import type { ReportOutcome } from '../../reports/persistence/report.repository.js';

export class ResolveReportDto {
  outcome: ReportOutcome;
}

export const RESOLVE_REPORT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['outcome'],
  properties: {
    outcome: { type: 'string', enum: ['actioned', 'dismissed'] },
  },
};
