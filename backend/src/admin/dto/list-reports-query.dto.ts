import type { ReportStatus } from '../../reports/entities/report.entity.js';

export class ListReportsQueryDto {
  status?: ReportStatus;
  page?: string;
}

export const LIST_REPORTS_QUERY_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    status: { type: 'string', enum: ['open', 'actioned', 'dismissed'] },
    page: { type: 'string', pattern: String.raw`^[1-9]\d{0,8}$` },
  },
};
