import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { noStore } from '../auth/no-store.middleware.js';
import { Report } from './entities/report.entity.js';
import { TypeOrmReportRepository } from './persistence/typeorm.report.repository.js';
import { ReportsController } from './reports.controller.js';
import { ReportPurgeService } from './services/report-purge.service.js';
import { ReportsService } from './services/reports.service.js';
import { TurnstileService } from './services/turnstile.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Report])],
  controllers: [ReportsController],
  providers: [
    TurnstileService,
    ReportsService,
    ReportPurgeService,
    { provide: 'ReportsRepository', useClass: TypeOrmReportRepository },
    { provide: 'ReportPurgeClock', useValue: () => new Date() },
  ],
  exports: [ReportsService],
})
export class ReportsModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(noStore).forRoutes(ReportsController);
  }
}
