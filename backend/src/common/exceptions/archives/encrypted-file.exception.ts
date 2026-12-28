import { ArchiveException } from './archive.exception.js';

export class EncryptedFileException extends ArchiveException {
  constructor(file: string) {
    super('encrypted_file', 'Encrypted files are not allowed', file);
  }
}
