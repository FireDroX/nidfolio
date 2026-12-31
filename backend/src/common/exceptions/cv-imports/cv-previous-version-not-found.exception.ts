import { NotFoundException } from '@nestjs/common';

export class CvPreviousVersionNotFoundException extends NotFoundException {
  constructor() {
    super({
      message: 'There is no previous version to restore',
      code: 'cv_previous_version_not_found',
    });
  }
}
