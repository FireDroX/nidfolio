import { SetMetadata } from '@nestjs/common';
import type { RateLimitedUsage } from '../rate-limits/rate-limits.js';

export const RATE_LIMITED_USAGE = 'rateLimitedUsage';

export const RateLimit = (usage: RateLimitedUsage) =>
  SetMetadata(RATE_LIMITED_USAGE, usage);
