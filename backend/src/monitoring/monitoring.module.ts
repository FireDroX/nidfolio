import { Global, Module } from '@nestjs/common';
import { BugsinkClientService } from './services/bugsink-client.service.js';
import { ErrorTrackerService } from './services/error-tracker.service.js';

@Global()
@Module({
  providers: [BugsinkClientService, ErrorTrackerService],
  exports: [ErrorTrackerService],
})
export class MonitoringModule {}
