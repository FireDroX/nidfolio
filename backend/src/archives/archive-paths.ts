import { constants } from 'node:fs';
import { posix } from 'node:path';
import { type Entry, getFileNameLowLevel } from 'yauzl';
import { DuplicatePathException } from '../common/exceptions/archives/duplicate-path.exception.js';
import { EncryptedFileException } from '../common/exceptions/archives/encrypted-file.exception.js';
import { ForbiddenFileTypeException } from '../common/exceptions/archives/forbidden-file-type.exception.js';
import { HiddenFileException } from '../common/exceptions/archives/hidden-file.exception.js';
import { PathConflictException } from '../common/exceptions/archives/path-conflict.exception.js';
import { PathTooLongException } from '../common/exceptions/archives/path-too-long.exception.js';
import { SymbolicLinkException } from '../common/exceptions/archives/symbolic-link.exception.js';
import { UnsafePathException } from '../common/exceptions/archives/unsafe-path.exception.js';
import { isSafeSegment } from '../common/safe-segment.js';
import { ALLOWED_EXTENSIONS } from './allowed-extensions.js';
import type { RepositoryFolder } from './repository-folder.js';

const MAX_FOLDER_DEPTH = 32;
const MAX_NORMALIZATION_SHRINK = 3;
const DRIVE_LETTER = /^[A-Za-z]:/;
const FORBIDDEN_CHARACTERS = /[\\\p{Cc}\p{Noncharacter_Code_Point}]/u;
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function decodeName(entry: Entry): string {
  try {
    return utf8.decode(entry.fileNameRaw);
  } catch {
    return getFileNameLowLevel(
      entry.generalPurposeBitFlag,
      entry.fileNameRaw,
      entry.extraFields,
      true,
    );
  }
}

function readName(decoded: string, maxBytes: number): string {
  if (Buffer.byteLength(decoded) > maxBytes * MAX_NORMALIZATION_SHRINK) {
    throw new PathTooLongException(decoded);
  }
  const name = decoded.normalize('NFC');
  if (
    Buffer.byteLength(name) > maxBytes ||
    name.split('/').length - 1 > MAX_FOLDER_DEPTH
  ) {
    throw new PathTooLongException(name);
  }
  return name;
}

function readSegments(name: string): string[] {
  const path = name.endsWith('/') ? name.slice(0, -1) : name;
  const segments = path.split('/');
  if (
    DRIVE_LETTER.test(name) ||
    FORBIDDEN_CHARACTERS.test(name) ||
    segments.some((part) => part === '' || part === '.' || part === '..')
  ) {
    throw new UnsafePathException(name);
  }
  return segments;
}

function assertRegular(entry: Entry, name: string): void {
  const type = (entry.externalFileAttributes >>> 16) & constants.S_IFMT;
  const isDirectory = type === constants.S_IFDIR && name.endsWith('/');
  if (type !== 0 && type !== constants.S_IFREG && !isDirectory) {
    throw new SymbolicLinkException(name);
  }
}

export class ArchivePaths {
  private readonly files = new Set<string>();
  private readonly folders = new Map<string, string>();
  private readonly folderEntries = new Set<string>();

  constructor(
    private readonly maxBytes: number,
    private readonly folder?: RepositoryFolder,
  ) {}

  relativeName(entry: Entry): string | null {
    const decoded = decodeName(entry);
    return this.folder ? this.folder.within(decoded.normalize('NFC')) : decoded;
  }

  accept(entry: Entry, relativeName = decodeName(entry)): string | null {
    const name = readName(relativeName, this.maxBytes);
    const segments = readSegments(name);
    if (this.folder && !segments.every(isSafeSegment)) {
      return null;
    }
    assertRegular(entry, name);
    if (entry.isEncrypted()) {
      throw new EncryptedFileException(name);
    }
    if (
      segments.includes('__MACOSX') ||
      segments[segments.length - 1] === '.DS_Store'
    ) {
      return null;
    }
    if (!segments.every(isSafeSegment)) {
      throw new HiddenFileException(name);
    }
    const path = segments.join('/');
    const folded = path.toLowerCase();
    this.addAncestors(path, folded);
    if (name.endsWith('/')) {
      this.addFolderEntry(path, folded);
      return null;
    }
    this.addFile(path, folded);
    const extension = posix.extname(path).slice(1).toLowerCase();
    if (ALLOWED_EXTENSIONS.has(extension)) {
      return path;
    }
    if (!this.folder) {
      throw new ForbiddenFileTypeException(path);
    }
    this.folder.ignore(path);
    return null;
  }

  private addAncestors(path: string, folded: string): void {
    let end = path.indexOf('/');
    let foldedEnd = folded.indexOf('/');
    while (end !== -1) {
      this.addFolder(path.slice(0, end), folded.slice(0, foldedEnd));
      end = path.indexOf('/', end + 1);
      foldedEnd = folded.indexOf('/', foldedEnd + 1);
    }
  }

  private addFolder(path: string, folded: string): void {
    if (this.files.has(folded)) {
      throw new PathConflictException(path);
    }
    const known = this.folders.get(folded);
    if (known !== undefined && known !== path) {
      throw new DuplicatePathException(path);
    }
    this.folders.set(folded, path);
  }

  private addFolderEntry(path: string, folded: string): void {
    this.addFolder(path, folded);
    if (this.folderEntries.has(folded)) {
      throw new DuplicatePathException(path);
    }
    this.folderEntries.add(folded);
  }

  private addFile(path: string, folded: string): void {
    if (this.files.has(folded)) {
      throw new DuplicatePathException(path);
    }
    if (this.folders.has(folded)) {
      throw new PathConflictException(path);
    }
    this.files.add(folded);
  }
}
