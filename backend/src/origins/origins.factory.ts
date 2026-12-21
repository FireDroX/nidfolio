import { ConfigService } from '@nestjs/config';
import type { Origins } from './origins.interface.js';

export function createOrigins(config: ConfigService): Origins {
  const origin = (key: string) => new URL(config.getOrThrow<string>(key));
  return {
    appName: config.getOrThrow<string>('APP_NAME'),
    isProduction: config.get<string>('NODE_ENV') === 'production',
    app: origin('APP_ORIGIN'),
    site: origin('SITE_ORIGIN'),
    projects: origin('PROJECTS_ORIGIN'),
  };
}

export function projectOrigin(origins: Origins, publicId: string): string {
  return `${origins.projects.protocol}//${publicId}.${origins.projects.host}`;
}
