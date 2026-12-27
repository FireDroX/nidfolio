import './config/load-env.js';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { installCrashReporter } from './monitoring/crash-reporter.js';
import { ErrorTrackerService } from './monitoring/services/error-tracker.service.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    abortOnError: false,
  });
  configureApp(app);
  await app.listen(process.env.PORT ?? 3000);
  installCrashReporter(app.get(ErrorTrackerService));
}
await bootstrap();
