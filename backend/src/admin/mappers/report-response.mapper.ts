import type { CountedReport } from '../../reports/services/reports.service.js';
import type { ReportResponseDto } from '../dto/report-response.dto.js';

export function toReportResponse({
  id,
  reason,
  message,
  status,
  createdAt,
  resolvedAt,
  portfolioId,
  portfolio,
  portfolioUsername,
  projectId,
  projectSlug,
  projectTitle,
  targetReports,
}: CountedReport): ReportResponseDto {
  return {
    id,
    reason,
    message,
    status,
    createdAt: createdAt.toISOString(),
    resolvedAt: resolvedAt?.toISOString() ?? null,
    portfolio: {
      id: portfolioId,
      username: portfolioUsername,
      status: portfolio?.status ?? null,
      deleted: portfolioId === null,
    },
    project:
      projectSlug === null || projectTitle === null
        ? null
        : {
            id: projectId,
            slug: projectSlug,
            title: projectTitle,
            deleted: projectId === null,
          },
    targetReports,
  };
}
