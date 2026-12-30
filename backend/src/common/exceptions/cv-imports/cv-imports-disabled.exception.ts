import { ServiceUnavailableException } from '@nestjs/common';

export class CvImportsDisabledException extends ServiceUnavailableException {
  constructor() {
    super({
      message: 'CV import is not available',
      code: 'cv_imports_disabled',
    });
  }
}
