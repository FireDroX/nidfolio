import { ArchiveException } from './archive.exception.js';

export class ArchiveTooLargeException extends ArchiveException {
  constructor() {
    super('archive_too_large', 'The archive is too large');
  }
}
