import { ArchiveException } from './archive.exception.js';

export class ForbiddenFileTypeException extends ArchiveException {
  constructor(file: string) {
    super('forbidden_file_type', 'This type of file is not allowed', file);
  }
}
