import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { ReportRateLimit } from '../common/decorators/report-rate-limit.decorator.js';
import { SchemaValidationPipe } from '../common/pipes/schema-validation.pipe.js';
import {
  CREATE_REPORT_SCHEMA,
  CreateReportDto,
} from './dto/create-report.dto.js';
import { ReportChallengeResponseDto } from './dto/report-challenge-response.dto.js';
import { ReportsService } from './services/reports.service.js';
import { TurnstileService } from './services/turnstile.service.js';

@Controller('reports')
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly turnstile: TurnstileService,
  ) {}

  @Get('challenge')
  challenge(): ReportChallengeResponseDto {
    return { siteKey: this.turnstile.siteKey };
  }

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ReportRateLimit()
  submit(
    @Body(new SchemaValidationPipe(CREATE_REPORT_SCHEMA))
    report: CreateReportDto,
  ): Promise<void> {
    return this.reports.submit(report);
  }
}
