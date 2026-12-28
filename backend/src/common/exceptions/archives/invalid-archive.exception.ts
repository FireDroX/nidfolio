import { ArchiveException } from './archive.exception.js';

export class InvalidArchiveException extends ArchiveException {
  constructor() {
    super(
      'invalid_archive',
      'The file is not a readable ZIP archive, or it is damaged',
    );
  }
}
