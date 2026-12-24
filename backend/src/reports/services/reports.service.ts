import { Inject, Injectable } from '@nestjs/common';
import { ReportNotFoundException } from '../../common/exceptions/reports/report-not-found.exception.js';
import type { Report, ReportStatus } from '../entities/report.entity.js';
import type {
  ReportOutcome,
  ReportRepository,
} from '../persistence/report.repository.js';

export const REPORT_PAGE_SIZE = 20;

export interface ReportPage {
  items: Report[];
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
    return { items, total, page, pageSize };
  }

  async resolve(id: number, outcome: ReportOutcome): Promise<Report> {
    await this.reports.resolveOpen(id, outcome, new Date());
    const report = await this.reports.findById(id);
    if (report === null) {
      throw new ReportNotFoundException();
    }
    return report;
  }
}
