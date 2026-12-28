import type { ConfigService } from '@nestjs/config';

export function isRegistrationOpen(config: ConfigService): boolean {
  return config.get<string>('REGISTRATION')?.trim() !== 'closed';
}
