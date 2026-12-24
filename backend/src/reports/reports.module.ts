import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Report } from './entities/report.entity.js';
import { TypeOrmReportRepository } from './persistence/typeorm.report.repository.js';
import { ReportPurgeService } from './services/report-purge.service.js';
import { ReportsService } from './services/reports.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Report])],
  providers: [
    ReportsService,
    ReportPurgeService,
    { provide: 'ReportsRepository', useClass: TypeOrmReportRepository },
    { provide: 'ReportPurgeClock', useValue: () => new Date() },
  ],
  exports: [ReportsService],
})
export class ReportsModule {}
