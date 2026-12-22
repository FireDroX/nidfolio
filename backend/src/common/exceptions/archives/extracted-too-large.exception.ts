import { ArchiveException } from './archive.exception.js';

export class ExtractedTooLargeException extends ArchiveException {
  constructor() {
    super('extracted_too_large', 'The unpacked files are too large');
  }
}
