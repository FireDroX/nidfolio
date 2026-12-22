export type ArchiveErrorCode =
  | 'invalid_archive'
  | 'archive_too_large'
  | 'extracted_too_large'
  | 'too_many_files'
  | 'path_too_long'
  | 'unsafe_path'
  | 'symbolic_link'
  | 'encrypted_file'
  | 'duplicate_path'
  | 'path_conflict'
  | 'hidden_file'
  | 'forbidden_file_type'
  | 'missing_index';

const SHOWN_NAME_LENGTH = 200;

function printable(name: string): string {
  return Array.from(name.replace(/\p{C}/gu, '\uFFFD'))
    .slice(0, SHOWN_NAME_LENGTH)
    .join('');
}

export abstract class ArchiveException extends Error {
  readonly file: string | null;

  constructor(
    readonly code: ArchiveErrorCode,
    message: string,
    entryName: string | null = null,
  ) {
    const file = entryName === null ? null : printable(entryName);
    super(file === null ? message : `${message}: ${file}`);
    this.file = file;
    this.name = new.target.name;
  }
}
