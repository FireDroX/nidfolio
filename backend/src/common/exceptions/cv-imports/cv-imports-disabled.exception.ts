import { NotFoundException } from '@nestjs/common';

export class CvImportsDisabledException extends NotFoundException {
  constructor() {
    super({
      message: 'CV import is not available',
      code: 'cv_imports_disabled',
    });
  }
}
