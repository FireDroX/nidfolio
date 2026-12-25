import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountModule } from './account/account.module.js';
import { AdminModule } from './admin/admin.module.js';
import { ArchivesModule } from './archives/archives.module.js';
import { AuthModule } from './auth/auth.module.js';
import {
  ApiThrottlerGuard,
  RATE_LIMITS,
} from './common/guards/api-throttler.guard.js';
import { OriginGuard } from './common/guards/origin.guard.js';
import { validateEnvironment } from './config/env.validation.js';
import { typeOrmConfig } from './config/typeorm.config.js';
import { HealthModule } from './health/health.module.js';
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
    ThrottlerModule.forRoot(RATE_LIMITS),
    OriginsModule,
    AuthModule,
    HealthModule,
    PortfoliosModule,
    PreviewsModule,
    ProjectsModule,
    TemplatesModule,
    ViewsModule,
    ReportsModule,
    RenderingModule,
    ArchivesModule,
    AccountModule,
    StorageCleanupModule,
    AdminModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ApiThrottlerGuard },
    { provide: APP_GUARD, useClass: OriginGuard },
  ],
})
export class AppModule {}
