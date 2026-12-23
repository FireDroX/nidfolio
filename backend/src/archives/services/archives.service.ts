import { Inject, Injectable, Logger } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { MissingIndexException } from '../../common/exceptions/archives/missing-index.exception.js';
import type { StorageService } from '../../storage/services/storage.service.js';
import { StoredFileResponder } from '../../storage/services/stored-file.responder.js';
import { withTimeLimit } from '../../storage/with-time-limit.js';
import { extractArchive } from '../archive-reader.js';
import type {
  ArchiveLimits,
  ArchiveWarning,
  ExtractedFile,
  StoredArchive,
} from '../archives.interface.js';
import { findExternalUrls } from '../external-urls.js';

const INDEX = 'index.html';
const SCANNED_BYTES = 2 * 1024 * 1024;
const MAX_WARNINGS = 100;
const DELETE_ATTEMPTS = 3;
const DELETE_RETRY_DELAY_MS = 200;
const SCANNED_KINDS: Partial<Record<string, 'html' | 'css'>> = {
  '.html': 'html',
  '.htm': 'html',
  '.css': 'css',
};

function soleFolder(files: ExtractedFile[]): string | null {
  const folders = new Set(
    files.map(({ path }) =>
      path.includes('/') ? path.slice(0, path.indexOf('/')) : null,
    ),
  );
  const [folder = null] = folders;
  return folders.size === 1 ? folder : null;
}

async function readStart(path: string, length: number): Promise<string> {
  const handle = await open(path, 'r');
  try {
    const buffer = Buffer.alloc(Math.min(length, SCANNED_BYTES));
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    return buffer.toString('utf8', 0, bytesRead);
  } finally {
    await handle.close();
  }
}

async function findWarnings(files: ExtractedFile[]): Promise<ArchiveWarning[]> {
  const warnings: ArchiveWarning[] = [];
  for (const { path, source, bytes } of files) {
    const kind = SCANNED_KINDS[posix.extname(path).toLowerCase()];
    if (kind === undefined || warnings.length >= MAX_WARNINGS) {
      continue;
    }
    const urls = findExternalUrls(await readStart(source, bytes), kind);
    for (const url of urls.slice(0, MAX_WARNINGS - warnings.length)) {
      warnings.push({ file: path, url });
    }
  }
  return warnings;
}

@Injectable()
export class ArchivesService {
  private readonly logger = new Logger(ArchivesService.name);

  constructor(
    @Inject('StorageService') private readonly storage: StorageService,
  ) {}

  async store(
    archivePath: string,
    keyPrefix: string,
    limits: ArchiveLimits,
    assertInTime: () => void = () => undefined,
  ): Promise<StoredArchive> {
    const directory = await mkdtemp(join(tmpdir(), 'archive-'));
    try {
      const files = await extractArchive(archivePath, directory, limits);
      if (!files.some(({ path }) => path === INDEX)) {
        throw new MissingIndexException(soleFolder(files));
      }
      const warnings = await findWarnings(files);
      const key = `${keyPrefix}/bundle-${randomBytes(16).toString('hex')}`;
      await this.upload(key, files, assertInTime);
      const bytes = files.reduce((sum, file) => sum + file.bytes, 0);
      return { key, bytes, warnings };
    } finally {
      await this.removeDirectory(directory);
    }
  }

  remove(key: string): Promise<void> {
    return this.discard(
      () => withTimeLimit(this.storage.listKeys(`${key}/`)),
      'The files of a discarded bundle could not be deleted',
    );
  }

  private async removeDirectory(directory: string): Promise<void> {
    try {
      await rm(directory, { recursive: true, force: true });
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException;
      this.logger.error(
        `The temporary folder of an archive could not be removed: ${code ?? 'unknown'}`,
      );
    }
  }

  private async upload(
    key: string,
    files: ExtractedFile[],
    assertInTime: () => void,
  ): Promise<void> {
    const attempted: string[] = [];
    try {
      for (const { path, source } of files) {
        assertInTime();
        const objectKey = `${key}/${path}`;
        attempted.push(objectKey);
        await withTimeLimit(
          this.storage.uploadFile(
            objectKey,
            source,
            StoredFileResponder.contentType(path),
          ),
          undefined,
          () =>
            void this.discard(
              () => [objectKey],
              'The files of a failed upload could not be deleted',
            ),
        );
      }
    } catch (error) {
      await this.discard(
        () => attempted,
        'The files of a failed upload could not be deleted',
      );
      throw error;
    }
  }

  private async discard(
    findKeys: () => string[] | Promise<string[]>,
    failure: string,
  ): Promise<void> {
    for (let attempt = 1; attempt <= DELETE_ATTEMPTS; attempt += 1) {
      try {
        await withTimeLimit(this.storage.deleteMany(await findKeys()));
        return;
      } catch {
        if (attempt < DELETE_ATTEMPTS) {
          await setTimeout(DELETE_RETRY_DELAY_MS);
        }
      }
    }
    this.logger.error(failure);
  }
}
