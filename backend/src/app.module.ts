import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { validateEnvironment } from './config/env.validation.js';
import { typeOrmConfig } from './config/typeorm.config.js';
import { HealthModule } from './health/health.module.js';
import { OriginsModule } from './origins/origins.module.js';
import { RenderingModule } from './rendering/rendering.module.js';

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
    HealthModule,
    RenderingModule,
  ],
})
export class AppModule {}
