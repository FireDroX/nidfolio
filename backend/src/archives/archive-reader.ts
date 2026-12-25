import { createWriteStream } from 'node:fs';
import { type FileHandle, open } from 'node:fs/promises';
import { join } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { crc32, createInflateRaw } from 'node:zlib';
import {
  type Entry,
  fromRandomAccessReaderPromise,
  RandomAccessReader,
  type ZipFile,
} from 'yauzl';
import { ArchiveException } from '../common/exceptions/archives/archive.exception.js';
import { ArchiveTooLargeException } from '../common/exceptions/archives/archive-too-large.exception.js';
import { ExtractedTooLargeException } from '../common/exceptions/archives/extracted-too-large.exception.js';
import { InvalidArchiveException } from '../common/exceptions/archives/invalid-archive.exception.js';
import { TooManyFilesException } from '../common/exceptions/archives/too-many-files.exception.js';
import { ArchivePaths } from './archive-paths.js';
import type { ArchiveLimits, ExtractedFile } from './archives.interface.js';
import type { RepositoryFolder } from './repository-folder.js';

const ENTRIES_PER_ALLOWED_FILE = 4;
const MAX_EXTRA_FIELD_BYTES = 1024;
const MAX_COMMENT_BYTES = 1024;
const CHUNK_BYTES = 64 * 1024;
const STORED = 0;
const DEFLATED = 8;

type ArchiveEntry = Pick<
  Entry,
  | 'compressionMethod'
  | 'compressedSize'
  | 'uncompressedSize'
  | 'crc32'
  | 'relativeOffsetOfLocalHeader'
>;

interface ArchiveFile {
  path: string;
  entry: ArchiveEntry;
}

class BoundedReader extends RandomAccessReader {
  constructor(
    private readonly handle: FileHandle,
    private readonly size: number,
  ) {
    super();
  }

  override read(
    buffer: Buffer,
    offset: number,
    length: number,
    position: number,
    callback: (error: Error | null, bytesRead?: number) => void,
  ): void {
    if (
      !Number.isSafeInteger(position) ||
      position < 0 ||
      position + length > this.size
    ) {
      setImmediate(callback, new InvalidArchiveException());
      return;
    }
    this.handle
      .read(buffer, offset, length, position)
      .then(({ bytesRead }) => callback(null, bytesRead))
      .catch(callback);
  }

  override close(callback: (error: Error | null) => void): void {
    callback(null);
  }
}

function keepForExtraction(entry: Entry): ArchiveEntry {
  return {
    compressionMethod: entry.compressionMethod,
    compressedSize: entry.compressedSize,
    uncompressedSize: entry.uncompressedSize,
    crc32: entry.crc32,
    relativeOffsetOfLocalHeader: entry.relativeOffsetOfLocalHeader,
  };
}

async function listFiles(
  zip: ZipFile,
  size: number,
  limits: ArchiveLimits,
  folder?: RepositoryFolder,
): Promise<ArchiveFile[]> {
  const maxEntries = limits.files * ENTRIES_PER_ALLOWED_FILE;
  if (!folder && zip.entryCount > maxEntries) {
    throw new TooManyFilesException();
  }
  const paths = new ArchivePaths(limits.pathLength, folder);
  let entries = 0;
  const files: ArchiveFile[] = [];
  let compressedBytes = 0;
  for await (const entry of zip.eachEntry()) {
    compressedBytes += entry.compressedSize;
    if (
      compressedBytes > size ||
      entry.extraFieldLength > MAX_EXTRA_FIELD_BYTES ||
      entry.fileCommentLength > MAX_COMMENT_BYTES
    ) {
      throw new InvalidArchiveException();
    }
    const name = paths.relativeName(entry);
    if (name === null) {
      continue;
    }
    if (++entries > maxEntries) {
      throw new TooManyFilesException();
    }
    const path = paths.accept(entry, name);
    if (path === null) {
      continue;
    }
    if (files.push({ path, entry: keepForExtraction(entry) }) > limits.files) {
      throw new TooManyFilesException();
    }
  }
  return files;
}

async function* readRange(
  handle: FileHandle,
  start: number,
  length: number,
): AsyncGenerator<Buffer> {
  const end = start + length;
  let position = start;
  while (position < end) {
    const chunk = Buffer.allocUnsafe(Math.min(CHUNK_BYTES, end - position));
    const { bytesRead } = await handle.read(chunk, 0, chunk.length, position);
    if (bytesRead === 0) {
      throw new InvalidArchiveException();
    }
    position += bytesRead;
    yield chunk.subarray(0, bytesRead);
  }
}

async function extractEntry(
  handle: FileHandle,
  zip: ZipFile,
  entry: ArchiveEntry,
  target: string,
  budget: number,
): Promise<number> {
  const { compressionMethod, compressedSize } = entry;
  if (compressionMethod !== STORED && compressionMethod !== DEFLATED) {
    throw new InvalidArchiveException();
  }
  const { fileDataStart } = await zip.readLocalFileHeaderPromise(
    entry as Entry,
    { minimal: true },
  );
  let bytes = 0;
  let checksum = 0;
  const meter = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      bytes += chunk.length;
      if (bytes > budget) {
        callback(new ExtractedTooLargeException());
        return;
      }
      checksum = crc32(chunk, checksum);
      callback(null, chunk);
    },
  });
  const source = readRange(handle, fileDataStart, compressedSize);
  const sink = createWriteStream(target, { flags: 'wx' });
  if (compressionMethod === DEFLATED) {
    await pipeline(source, createInflateRaw(), meter, sink);
  } else {
    await pipeline(source, meter, sink);
  }
  if (bytes !== entry.uncompressedSize || checksum !== entry.crc32) {
    throw new InvalidArchiveException();
  }
  return bytes;
}

function toArchiveError(error: unknown): unknown {
  const isSystemError = (error as NodeJS.ErrnoException).syscall !== undefined;
  return error instanceof ArchiveException || isSystemError
    ? error
    : new InvalidArchiveException();
}

export async function extractArchive(
  archivePath: string,
  directory: string,
  limits: ArchiveLimits,
  folder?: RepositoryFolder,
): Promise<ExtractedFile[]> {
  const handle = await open(archivePath, 'r');
  try {
    const { size } = await handle.stat();
    if (size > limits.archiveBytes) {
      throw new ArchiveTooLargeException();
    }
    const zip = await fromRandomAccessReaderPromise(
      new BoundedReader(handle, size),
      size,
      {
        lazyEntries: true,
        autoClose: false,
        decodeStrings: false,
        validateEntrySizes: false,
      },
    );
    const files = await listFiles(zip, size, limits, folder);
    const extracted: ExtractedFile[] = [];
    let budget = limits.extractedBytes;
    for (const [index, { path, entry }] of files.entries()) {
      const source = join(directory, String(index));
      const bytes = await extractEntry(handle, zip, entry, source, budget);
      budget -= bytes;
      extracted.push({ path, source, bytes });
    }
    return extracted;
  } catch (error) {
    throw toArchiveError(error);
  } finally {
    await handle.close();
  }
}
