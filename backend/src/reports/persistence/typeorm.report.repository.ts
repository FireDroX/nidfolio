import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Not, Repository } from 'typeorm';
import { Report } from '../entities/report.entity.js';
import {
  NewReport,
  ReportOutcome,
  ReportQuery,
  ReportRepository,
  TargetReportTotal,
} from './report.repository.js';

const RECORD_PORTFOLIO_REPORT = String.raw`INSERT INTO reports (portfolio_id, portfolio_username, reason, message, reporter_email)
SELECT id, username, ?, ?, ? FROM portfolios WHERE username = ? AND status = 'published'`;

const RECORD_PROJECT_REPORT = String.raw`INSERT INTO reports (portfolio_id, project_id, portfolio_username, project_slug, project_title, reason, message, reporter_email)
SELECT portfolios.id, projects.id, portfolios.username, projects.slug, projects.name, ?, ?, ?
FROM portfolios JOIN projects ON projects.portfolio_id = portfolios.id
WHERE portfolios.username = ? AND portfolios.status = 'published' AND projects.slug = ? AND projects.published`;

@Injectable()
export class TypeOrmReportRepository implements ReportRepository {
  constructor(
    @InjectRepository(Report) private readonly reports: Repository<Report>,
  ) {}

  async record({
    username,
    projectSlug,
    reason,
    message,
    reporterEmail,
  }: NewReport): Promise<void> {
    const values = [reason, message, reporterEmail, username];
    await (projectSlug === null
      ? this.reports.query(RECORD_PORTFOLIO_REPORT, values)
      : this.reports.query(RECORD_PROJECT_REPORT, [...values, projectSlug]));
  }

  findPage({
    status,
    page,
    pageSize,
  }: ReportQuery): Promise<[Report[], number]> {
    const query = this.reports
      .createQueryBuilder('report')
      .leftJoinAndSelect('report.portfolio', 'portfolio')
      .orderBy('report.createdAt', 'DESC')
      .addOrderBy('report.id', 'DESC')
      .offset((page - 1) * pageSize)
      .limit(pageSize);
    if (status !== undefined) {
      query.where('report.status = :status', { status });
    }
    return query.getManyAndCount();
  }

  findById(id: number): Promise<Report | null> {
    return this.reports.findOne({
      where: { id },
      relations: { portfolio: true },
    });
  }

  async countByTargets(portfolioIds: number[]): Promise<TargetReportTotal[]> {
    if (portfolioIds.length === 0) {
      return [];
    }
    const rows = await this.reports
      .createQueryBuilder('report')
      .select('report.portfolioId', 'portfolioId')
      .addSelect('report.projectId', 'projectId')
      .addSelect('COUNT(*)', 'total')
      .where('report.portfolioId IN (:...portfolioIds)', { portfolioIds })
      .andWhere('(report.projectId IS NOT NULL OR report.projectSlug IS NULL)')
      .groupBy('report.portfolioId')
      .addGroupBy('report.projectId')
      .getRawMany<{
        portfolioId: number;
        projectId: number | null;
        total: string;
      }>();
    return rows.map((row) => ({ ...row, total: Number(row.total) }));
  }

  async resolveOpen(
    id: number,
    outcome: ReportOutcome,
    resolvedAt: Date,
  ): Promise<void> {
    await this.reports.update(
      { id, status: 'open' },
      { status: outcome, resolvedAt },
    );
  }

  async deleteResolvedBefore(limit: Date): Promise<number> {
    const { affected } = await this.reports.delete({
      status: Not('open'),
      resolvedAt: LessThan(limit),
    });
    return affected ?? 0;
  }
}
