import { ArchiveException } from './archive.exception.js';

export class PathTooLongException extends ArchiveException {
  constructor(file: string) {
    super('path_too_long', 'A path is too long or too deeply nested', file);
  }
}
