import { ArchiveException } from './archive.exception.js';

export class DuplicatePathException extends ArchiveException {
  constructor(file: string) {
    super('duplicate_path', 'A name appears twice', file);
  }
}
