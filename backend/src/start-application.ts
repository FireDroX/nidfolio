import { ConsoleLogger, Logger } from '@nestjs/common';
import { ApplicationStartException } from './common/exceptions/startup/application-start.exception.js';

class StartupLogger extends ConsoleLogger {
  override error(): void {}
}

export async function startApplication(
  bootstrap: () => Promise<unknown>,
): Promise<void> {
  Logger.overrideLogger(new StartupLogger());
  try {
    await bootstrap();
  } catch (error) {
    throw new ApplicationStartException(error);
  } finally {
    Logger.overrideLogger(new ConsoleLogger());
  }
}
