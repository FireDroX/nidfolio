import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountModule } from './account/account.module.js';
import { AdminModule } from './admin/admin.module.js';
import { ArchivesModule } from './archives/archives.module.js';
import { AuthModule } from './auth/auth.module.js';
import { OriginGuard } from './common/guards/origin.guard.js';
import {
  ApiRateLimitGuard,
  UsageRateLimitGuard,
} from './common/guards/rate-limit.guard.js';
import { RateLimitCounter } from './common/rate-limits/rate-limit-counter.js';
import { RATE_LIMITS } from './common/rate-limits/rate-limits.js';
import { validateEnvironment } from './config/env.validation.js';
import { typeOrmConfig } from './config/typeorm.config.js';
import { CvDocumentsModule } from './cv-documents/cv-documents.module.js';
import { CvImportsModule } from './cv-imports/cv-imports.module.js';
import { CvSettingsModule } from './cv-settings/cv-settings.module.js';
import { FeedbackModule } from './feedback/feedback.module.js';
import { HealthModule } from './health/health.module.js';
import { MonitoringModule } from './monitoring/monitoring.module.js';
import { OriginsModule } from './origins/origins.module.js';
import { PortfoliosModule } from './portfolios/portfolios.module.js';
import { PreviewsModule } from './previews/previews.module.js';
import { ProjectsModule } from './projects/projects.module.js';
import { RenderingModule } from './rendering/rendering.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { StorageCleanupModule } from './storage/cleanup/storage-cleanup.module.js';
import { TemplatesModule } from './templates/templates.module.js';
import { ViewsModule } from './views/views.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: true,
      validate: validateEnvironment,
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: typeOrmConfig,
    }),
    OriginsModule,
    MonitoringModule,
    AuthModule,
    HealthModule,
    PortfoliosModule,
    PreviewsModule,
    ProjectsModule,
    TemplatesModule,
    ViewsModule,
    ReportsModule,
    FeedbackModule,
    RenderingModule,
    ArchivesModule,
    AccountModule,
    CvImportsModule,
    CvDocumentsModule,
    CvSettingsModule,
    StorageCleanupModule,
    AdminModule,
  ],
  providers: [
    { provide: 'RateLimits', useValue: RATE_LIMITS },
    RateLimitCounter,
    { provide: APP_GUARD, useClass: ApiRateLimitGuard },
    { provide: APP_GUARD, useClass: OriginGuard },
    { provide: APP_GUARD, useClass: UsageRateLimitGuard },
  ],
})
export class AppModule {}
