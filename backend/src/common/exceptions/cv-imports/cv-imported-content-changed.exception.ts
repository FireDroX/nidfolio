import { ConflictException } from '@nestjs/common';

export class CvImportedContentChangedException extends ConflictException {
  constructor() {
    super({
      message: 'Content changed since the import would be lost',
      code: 'cv_imported_content_changed',
    });
  }
}
