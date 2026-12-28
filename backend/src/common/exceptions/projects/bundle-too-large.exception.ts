import { PayloadTooLargeException } from '@nestjs/common';
import { ArchiveTooLargeException } from '../archives/archive-too-large.exception.js';
import type { ArchiveException } from '../archives/archive.exception.js';

export class BundleTooLargeException extends PayloadTooLargeException {
  constructor(
    { message, code, file }: ArchiveException = new ArchiveTooLargeException(),
  ) {
    super({ message, field: 'file', code, file: file ?? undefined });
  }
}
