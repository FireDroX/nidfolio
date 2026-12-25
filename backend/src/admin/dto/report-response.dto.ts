import type { PortfolioStatus } from '../../portfolios/entities/portfolio.entity.js';
import type {
  ReportReason,
  ReportStatus,
} from '../../reports/entities/report.entity.js';

export class ReportResponseDto {
  id: number;
  reason: ReportReason;
  message: string | null;
  reporterEmail?: string | null;
  status: ReportStatus;
  createdAt: string;
  resolvedAt: string | null;
  portfolio: {
    id: number | null;
    username: string;
    status: PortfolioStatus | null;
    deleted: boolean;
  };
  project: {
    id: number | null;
    slug: string;
    title: string;
    deleted: boolean;
  } | null;
  targetReports: number | null;
}

export class ReportPageResponseDto {
  items: ReportResponseDto[];
  total: number;
  page: number;
  pageSize: number;
}
