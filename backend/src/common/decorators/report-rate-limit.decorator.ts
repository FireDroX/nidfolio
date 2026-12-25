import { SetMetadata } from '@nestjs/common';

export const REPORT_RATE_LIMIT = 'report';

export const ReportRateLimit = () => SetMetadata(REPORT_RATE_LIMIT, true);
