import { ArchiveException } from './archive.exception.js';

export class UnsafePathException extends ArchiveException {
  constructor(file: string) {
    super('unsafe_path', 'A path is not allowed', file);
  }
}
