import type {
  Report,
  ReportReason,
  ReportStatus,
} from '../entities/report.entity.js';

export type ReportOutcome = Exclude<ReportStatus, 'open'>;

export interface ReportQuery {
  status?: ReportStatus;
  page: number;
  pageSize: number;
}

export interface NewReport {
  username: string;
  projectSlug: string | null;
  reason: ReportReason;
  message: string | null;
  reporterEmail: string | null;
}

export interface ReportRepository {
  record(report: NewReport): Promise<void>;
  findPage(query: ReportQuery): Promise<[Report[], number]>;
  findById(id: number): Promise<Report | null>;
  resolveOpen(
    id: number,
    outcome: ReportOutcome,
    resolvedAt: Date,
  ): Promise<void>;
  deleteResolvedBefore(limit: Date): Promise<number>;
}
