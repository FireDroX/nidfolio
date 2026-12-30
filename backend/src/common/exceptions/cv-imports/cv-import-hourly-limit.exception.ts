import { TooManyRequestsException } from '../rate-limits/too-many-requests.exception.js';

export class CvImportHourlyLimitException extends TooManyRequestsException {
  constructor(retryAfterSeconds: number) {
    super(
      {
        message: 'Only one CV import per hour, try again later',
        code: 'cv_import_hourly_limit',
      },
      retryAfterSeconds,
    );
  }
}
