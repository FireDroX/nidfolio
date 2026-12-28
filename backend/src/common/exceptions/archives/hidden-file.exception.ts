import { ArchiveException } from './archive.exception.js';

export class HiddenFileException extends ArchiveException {
  constructor(file: string) {
    super('hidden_file', 'Hidden files are not allowed', file);
  }
}
