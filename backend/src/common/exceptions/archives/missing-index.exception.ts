import { ArchiveException } from './archive.exception.js';

const MISSING = 'index.html is missing at the root of the archive';

export class MissingIndexException extends ArchiveException {
  constructor(folder: string | null) {
    super(
      'missing_index',
      folder === null
        ? MISSING
        : `${MISSING}. Everything is in one folder: zip the contents of that folder, not the folder itself`,
      folder,
    );
  }
}
