import { ServiceUnavailableException } from '@nestjs/common';

export class CvImportQuotaReachedException extends ServiceUnavailableException {
  constructor(appName: string) {
    super({
      message: `${appName} is a student product with a very small budget. The AI quota is reached for today: try again tomorrow, or fill in your portfolio by hand`,
      code: 'cv_import_quota_reached',
    });
  }
}
