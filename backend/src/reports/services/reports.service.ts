import { Inject, Injectable } from '@nestjs/common';
import { ReportNotFoundException } from '../../common/exceptions/reports/report-not-found.exception.js';
import type { Report, ReportStatus } from '../entities/report.entity.js';
import type {
  ReportOutcome,
  ReportRepository,
} from '../persistence/report.repository.js';

export const REPORT_PAGE_SIZE = 20;

export type CountedReport = Report & { targetReports: number | null };

export interface ReportPage {
  items: CountedReport[];
  total: number;
  page: number;
  pageSize: number;
}

@Injectable()
export class ReportsService {
  constructor(
    @Inject('ReportsRepository')
    private readonly reports: ReportRepository,
  ) {}

  async list({
    status,
    page,
  }: {
    status?: ReportStatus;
    page: number;
  }): Promise<ReportPage> {
    const pageSize = REPORT_PAGE_SIZE;
    const [items, total] = await this.reports.findPage({
      status,
      page,
      pageSize,
    });
    return { items: await this.countTargets(items), total, page, pageSize };
  }

  async resolve(id: number, outcome: ReportOutcome): Promise<CountedReport> {
    await this.reports.resolveOpen(id, outcome, new Date());
    const report = await this.reports.findById(id);
    if (report === null) {
      throw new ReportNotFoundException();
    }
    const [counted] = await this.countTargets([report]);
    return counted;
  }

  private async countTargets(reports: Report[]): Promise<CountedReport[]> {
    const portfolioIds = new Set(
      reports.flatMap(({ portfolioId }) => portfolioId ?? []),
    );
    const totals = new Map(
      (await this.reports.countByTargets([...portfolioIds])).map(
        ({ portfolioId, projectId, total }) => [
          targetKey(portfolioId, projectId),
          total,
        ],
      ),
    );
    return reports.map((report) => ({
      ...report,
      targetReports: isTargetDeleted(report)
        ? null
        : (totals.get(targetKey(report.portfolioId, report.projectId)) ?? null),
    }));
  }
}

function targetKey(portfolioId: number | null, projectId: number | null) {
  return `${portfolioId}:${projectId}`;
}

function isTargetDeleted({ portfolioId, projectId, projectSlug }: Report) {
  return portfolioId === null || (projectId === null && projectSlug !== null);
}
