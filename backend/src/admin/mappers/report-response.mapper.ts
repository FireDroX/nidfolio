import type { CountedReport } from '../../reports/services/reports.service.js';
import type { ReportResponseDto } from '../dto/report-response.dto.js';

export function toReportResponse(
  {
    id,
    reason,
    message,
    reporterEmail,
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
  }: CountedReport,
  adminId: number,
): ReportResponseDto {
  return {
    id,
    reason,
    message,
    ...(portfolio?.userId === adminId ? {} : { reporterEmail }),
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
