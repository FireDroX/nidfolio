import { ArchiveException } from './archive.exception.js';

export class PathConflictException extends ArchiveException {
  constructor(file: string) {
    super('path_conflict', 'A file and a folder have the same name', file);
  }
}
