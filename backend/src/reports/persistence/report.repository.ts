import type { Report, ReportStatus } from '../entities/report.entity.js';

export type ReportOutcome = Exclude<ReportStatus, 'open'>;

export interface ReportQuery {
  status?: ReportStatus;
  page: number;
  pageSize: number;
}

export interface TargetReportTotal {
  portfolioId: number;
  projectId: number | null;
  total: number;
}

export interface ReportRepository {
  findPage(query: ReportQuery): Promise<[Report[], number]>;
  findById(id: number): Promise<Report | null>;
  countByTargets(portfolioIds: number[]): Promise<TargetReportTotal[]>;
  resolveOpen(
    id: number,
    outcome: ReportOutcome,
    resolvedAt: Date,
  ): Promise<void>;
  deleteResolvedBefore(limit: Date): Promise<number>;
}
