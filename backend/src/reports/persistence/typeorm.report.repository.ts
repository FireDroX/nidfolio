import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { ResultSetHeader } from 'mysql2';
import { LessThan, Not, Repository } from 'typeorm';
import { Report } from '../entities/report.entity.js';
import {
  NewReport,
  RecordedReport,
  ReportOutcome,
  ReportQuery,
  ReportRepository,
  TargetReportTotal,
} from './report.repository.js';

const LOCK_PORTFOLIO = String.raw`SELECT id FROM portfolios WHERE username = ? FOR UPDATE`;

const RECORD_PORTFOLIO_REPORT = String.raw`INSERT INTO reports (portfolio_id, portfolio_username, reason, message, reporter_email)
SELECT id, username, ?, ?, ? FROM portfolios WHERE username = ? AND status = 'published'`;

const RECORD_PROJECT_REPORT = String.raw`INSERT INTO reports (portfolio_id, project_id, portfolio_username, project_slug, project_title, reason, message, reporter_email)
SELECT portfolios.id, projects.id, portfolios.username, projects.slug, projects.name, ?, ?, ?
FROM portfolios JOIN projects ON projects.portfolio_id = portfolios.id
WHERE portfolios.username = ? AND portfolios.status = 'published' AND projects.slug = ? AND projects.published`;

const FIND_OTHER_OPEN_REPORT = String.raw`SELECT other.id FROM reports AS created
JOIN reports AS other ON other.portfolio_id = created.portfolio_id AND other.id <> created.id
WHERE created.id = ? AND other.status = 'open' AND other.project_id <=> created.project_id
AND (other.project_id IS NOT NULL OR other.project_slug IS NULL)
LIMIT 1`;

@Injectable()
export class TypeOrmReportRepository implements ReportRepository {
  constructor(
    @InjectRepository(Report) private readonly reports: Repository<Report>,
  ) {}

  record({
    username,
    projectSlug,
    reason,
    message,
    reporterEmail,
  }: NewReport): Promise<RecordedReport | null> {
    const values = [reason, message, reporterEmail, username];
    return this.reports.manager.transaction(
      'READ COMMITTED',
      async (manager) => {
        await manager.query(LOCK_PORTFOLIO, [username]);
        const { affectedRows, insertId } = await (projectSlug === null
          ? manager.query<ResultSetHeader>(RECORD_PORTFOLIO_REPORT, values)
          : manager.query<ResultSetHeader>(RECORD_PROJECT_REPORT, [
              ...values,
              projectSlug,
            ]));
        if (affectedRows === 0) {
          return null;
        }
        const others = await manager.query<unknown[]>(FIND_OTHER_OPEN_REPORT, [
          insertId,
        ]);
        return { id: insertId, isFirstOpen: others.length === 0 };
      },
    );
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
