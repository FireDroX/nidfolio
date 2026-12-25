import { Inject, Injectable } from '@nestjs/common';
import { InvalidReporterEmailException } from '../../common/exceptions/reports/invalid-reporter-email.exception.js';
import { ReportNotFoundException } from '../../common/exceptions/reports/report-not-found.exception.js';
import {
  CONTACT_EMAIL_PATTERN,
  SLUG_PATTERN,
} from '../../common/variables.global.js';
import { cleanText } from '../../portfolios/clean-text.js';
import { findUsernameProblem } from '../../portfolios/username-rules.js';
import type { CreateReportDto } from '../dto/create-report.dto.js';
import type { Report, ReportStatus } from '../entities/report.entity.js';
import type {
  ReportOutcome,
  ReportRepository,
} from '../persistence/report.repository.js';
import { TurnstileService } from './turnstile.service.js';

export const REPORT_PAGE_SIZE = 20;
const MAX_SLUG_LENGTH = 60;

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
    private readonly turnstile: TurnstileService,
  ) {}

  async submit({
    portfolio,
    project = null,
    reason,
    message = null,
    email = null,
    turnstileToken,
  }: CreateReportDto): Promise<void> {
    const reporterEmail = readReporterEmail(email);
    await this.turnstile.verify(turnstileToken);
    if (!isPossibleTarget(portfolio, project)) {
      return;
    }
    await this.reports.record({
      username: portfolio,
      projectSlug: project,
      reason,
      message: cleanText(message),
      reporterEmail,
    });
  }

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

function readReporterEmail(value: string | null): string | null {
  const email = cleanText(value);
  if (email !== null && !CONTACT_EMAIL_PATTERN.test(email)) {
    throw new InvalidReporterEmailException();
  }
  return email;
}

function isPossibleTarget(username: string, slug: string | null): boolean {
  return (
    findUsernameProblem(username) === null &&
    (slug === null ||
      (slug.length <= MAX_SLUG_LENGTH && SLUG_PATTERN.test(slug)))
  );
}
