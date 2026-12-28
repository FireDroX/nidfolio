import { ArchiveException } from './archive.exception.js';

export class TooManyFilesException extends ArchiveException {
  constructor() {
    super('too_many_files', 'The archive holds too many files');
  }
}
