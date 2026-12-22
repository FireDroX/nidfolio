import { ArchiveException } from './archive.exception.js';

export class SymbolicLinkException extends ArchiveException {
  constructor(file: string) {
    super('symbolic_link', 'Links and special files are not allowed', file);
  }
}
