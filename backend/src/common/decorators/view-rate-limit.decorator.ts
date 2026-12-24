import { SetMetadata } from '@nestjs/common';

export const VIEW_RATE_LIMIT = 'view';

export const ViewRateLimit = () => SetMetadata(VIEW_RATE_LIMIT, true);
