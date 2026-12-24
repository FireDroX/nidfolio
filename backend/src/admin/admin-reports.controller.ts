import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ReportNotFoundException } from '../common/exceptions/reports/report-not-found.exception.js';
import { AdminGuard } from '../common/guards/admin.guard.js';
import { SchemaValidationPipe } from '../common/pipes/schema-validation.pipe.js';
import { parseItemId } from '../portfolios/item-id.js';
import { ReportsService } from '../reports/services/reports.service.js';
import {
  LIST_REPORTS_QUERY_SCHEMA,
  ListReportsQueryDto,
} from './dto/list-reports-query.dto.js';
import {
  ReportPageResponseDto,
  ReportResponseDto,
} from './dto/report-response.dto.js';
import {
  RESOLVE_REPORT_SCHEMA,
  ResolveReportDto,
} from './dto/resolve-report.dto.js';
import { toReportResponse } from './mappers/report-response.mapper.js';

@Controller('admin/reports')
@UseGuards(AdminGuard)
export class AdminReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get()
  async list(
    @Query(new SchemaValidationPipe(LIST_REPORTS_QUERY_SCHEMA))
    { status, page = '1' }: ListReportsQueryDto,
  ): Promise<ReportPageResponseDto> {
    const { items, ...rest } = await this.reports.list({
      status,
      page: Number(page),
    });
    return { items: items.map(toReportResponse), ...rest };
  }

  @Post(':id/resolve')
  @HttpCode(HttpStatus.OK)
  async resolve(
    @Param('id') id: string,
    @Body(new SchemaValidationPipe(RESOLVE_REPORT_SCHEMA))
    { outcome }: ResolveReportDto,
  ): Promise<ReportResponseDto> {
    const reportId = parseItemId(id);
    if (reportId === null) {
      throw new ReportNotFoundException();
    }
    return toReportResponse(await this.reports.resolve(reportId, outcome));
  }
}
