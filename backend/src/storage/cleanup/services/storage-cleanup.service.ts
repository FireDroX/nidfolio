import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import type { Readable } from 'node:stream';
import { errorReason } from '../../../common/error-reason.js';
import { StorageObjectNotFoundException } from '../../../common/exceptions/storage/storage-object-not-found.exception.js';
import { ErrorTrackerService } from '../../../monitoring/services/error-tracker.service.js';
import type { StorageService } from '../../services/storage.service.js';
import { withTimeLimit } from '../../with-time-limit.js';
import type { StorageReferenceRepository } from '../persistence/storage-reference.repository.js';

export const FIRST_CLEANUP_DELAY_MS = 10 * 60 * 1000;
export const CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000;
export const GRACE_PERIOD_MS = 24 * 60 * 60 * 1000;
export const CLEANUP_BATCH_SIZE = 500;
export const MAX_ORPHANS_PER_RUN = 10_000;
export const MARKER_KEY = 'cleanup/database-identity';

const IDENTITY_LENGTH = 64;
const IDENTITY = /^[0-9a-f]{64}$/;
const BUNDLE_INDEX = '/index.html';

const ROOT = 'portfolios/';
const PORTFOLIO_KEY = /^portfolios\/([1-9]\d*)\/(.+)$/s;
const KNOWN_NAME =
  /^(?:avatar-[^/]+|projects\/[a-z0-9]{16}\/(?:image-[^/]+|bundle-[^/]+\/.+))$/s;

interface StoredFile {
  key: string;
  portfolioId: number;
  name: string;
}

function parseKey(key: string): StoredFile | null {
  const match = PORTFOLIO_KEY.exec(key);
  const portfolioId = Number(match?.[1]);
  return match && Number.isSafeInteger(portfolioId)
    ? { key, portfolioId, name: match[2] }
    : null;
}

function isReferenced({ key }: StoredFile, references: string[] = []): boolean {
  return references.some(
    (reference) => key === reference || key.startsWith(`${reference}/`),
  );
}

function isOrphan(file: StoredFile, references: string[] | undefined): boolean {
  return (
    references === undefined ||
    (KNOWN_NAME.test(file.name) && !isReferenced(file, references))
  );
}

async function* eachWithinTimeLimit<T>(
  items: AsyncIterable<T>,
): AsyncGenerator<T> {
  const iterator = items[Symbol.asyncIterator]();
  for (
    let next = await withTimeLimit(iterator.next());
    !next.done;
    next = await withTimeLimit(iterator.next())
  ) {
    yield next.value;
  }
}

async function readStart(stream: Readable): Promise<string> {
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of stream as AsyncIterable<Buffer>) {
    chunks.push(chunk);
    length += chunk.length;
    if (length > IDENTITY_LENGTH) {
      break;
    }
  }
  return Buffer.concat(chunks).toString();
}

@Injectable()
export class StorageCleanupService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(StorageCleanupService.name);
  private running: Promise<void> | null = null;
  private timer?: NodeJS.Timeout;
  private stopping = false;

  constructor(
    @Inject('StorageReferenceRepository')
    private readonly references: StorageReferenceRepository,
    @Inject('StorageService') private readonly storage: StorageService,
    @Inject('StorageCleanupClock') private readonly now: () => Date,
    private readonly tracker: ErrorTrackerService,
  ) {}

  onApplicationBootstrap(): void {
    this.timer = setTimeout(() => {
      this.timer = setInterval(
        () => void this.run(),
        CLEANUP_INTERVAL_MS,
      ).unref();
      void this.run();
    }, FIRST_CLEANUP_DELAY_MS).unref();
  }

  async onModuleDestroy(): Promise<void> {
    this.stopping = true;
    clearTimeout(this.timer);
    await this.running;
  }

  run(): Promise<void> {
    this.running ??= this.clean().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async clean(): Promise<void> {
    try {
      const ran = await this.references.withLock(() => this.deleteOrphans());
      if (!ran) {
        this.logger.log('Storage cleanup skipped: another one is running');
      }
    } catch (error) {
      this.logger.error(`Storage cleanup stopped: ${errorReason(error)}`);
      this.tracker.captureUnexpected(error, 'job storage-cleanup');
    }
  }

  private async deleteOrphans(): Promise<void> {
    const identity = await this.references.findStorageIdentity();
    const bundles = await this.references.findBundleKeys();
    const unseen = new Set(bundles);
    const orphans = await this.findOrphans(unseen);
    if (
      orphans === null ||
      !(await this.proveOwnership(identity, bundles.length, unseen.size))
    ) {
      return;
    }
    let deleted = 0;
    for (
      let start = 0;
      start < orphans.length && !this.stopping;
      start += CLEANUP_BATCH_SIZE
    ) {
      const batch = await this.keepOrphans(
        orphans.slice(start, start + CLEANUP_BATCH_SIZE),
      );
      await withTimeLimit(this.storage.deleteMany(batch.map(({ key }) => key)));
      deleted += batch.length;
    }
    this.logger.log(`Storage cleanup: ${deleted} files deleted`);
  }

  private async proveOwnership(
    identity: string | null,
    referenced: number,
    missing: number,
  ): Promise<boolean> {
    if (identity === null || !IDENTITY.test(identity)) {
      this.logger.warn(
        'Storage cleanup aborted: this database has no valid identity',
      );
      return false;
    }
    const marker = await this.readMarker();
    if (marker === identity) {
      return true;
    }
    if (marker !== null) {
      this.logger.warn(
        'Storage cleanup aborted: the storage does not belong to this database',
      );
    } else if (referenced === 0) {
      this.logger.log(
        'Storage not claimed, nothing deleted: this database references no playable bundle',
      );
    } else if (missing > 0) {
      this.logger.warn(
        'Storage not claimed, nothing deleted: playable bundles of this database are missing from it',
      );
    } else {
      await this.claim(identity);
    }
    return false;
  }

  private async claim(identity: string): Promise<void> {
    const unexplained = await this.countUnexplained();
    if (unexplained === null) {
      return;
    }
    if (unexplained > 0) {
      this.logger.warn(
        `Storage not claimed, nothing deleted: files in it that this database does not reference: ${unexplained}`,
      );
      return;
    }
    await withTimeLimit(
      this.storage.upload(MARKER_KEY, Buffer.from(identity), 'text/plain'),
    );
    this.logger.log(
      'Storage claimed by this database, nothing deleted until the next run',
    );
  }

  private async countUnexplained(): Promise<number | null> {
    let unexplained = 0;
    let batch: StoredFile[] = [];
    const sort = async () => {
      if (batch.length > 0) {
        const references = await this.findReferences(batch);
        unexplained += batch.filter(
          (file) => !isReferenced(file, references.get(file.portfolioId)),
        ).length;
      }
      batch = [];
    };

    const objects = eachWithinTimeLimit(this.storage.listObjects(ROOT));
    for await (const { key } of objects) {
      if (this.stopping) {
        return null;
      }
      const file = parseKey(key);
      if (file === null) {
        unexplained += 1;
        continue;
      }
      batch.push(file);
      if (batch.length === CLEANUP_BATCH_SIZE) {
        await sort();
      }
    }
    await sort();
    return unexplained;
  }

  private async readMarker(): Promise<string | null> {
    let stream: Readable;
    try {
      stream = await withTimeLimit(
        this.storage.openStream(MARKER_KEY),
        undefined,
        (late) => late.destroy(),
      );
    } catch (error) {
      if (error instanceof StorageObjectNotFoundException) {
        return null;
      }
      throw error;
    }
    try {
      return await withTimeLimit(readStart(stream));
    } finally {
      stream.destroy();
    }
  }

  private async findOrphans(
    unseenBundles: Set<string>,
  ): Promise<StoredFile[] | null> {
    const latest = this.now().getTime() - GRACE_PERIOD_MS;
    const orphans: StoredFile[] = [];
    let batch: StoredFile[] = [];
    let highestId = 0;
    const sort = async () => {
      const room = MAX_ORPHANS_PER_RUN - orphans.length;
      if (batch.length > 0 && room > 0) {
        orphans.push(...(await this.keepOrphans(batch)).slice(0, room));
      }
      batch = [];
    };

    const objects = eachWithinTimeLimit(this.storage.listObjects(ROOT));
    for await (const { key, lastModified } of objects) {
      if (this.stopping) {
        return null;
      }
      if (key.endsWith(BUNDLE_INDEX)) {
        unseenBundles.delete(key.slice(0, -BUNDLE_INDEX.length));
      }
      const file = parseKey(key);
      if (file === null) {
        continue;
      }
      highestId = Math.max(highestId, file.portfolioId);
      if (lastModified && lastModified.getTime() <= latest) {
        batch.push(file);
        if (batch.length === CLEANUP_BATCH_SIZE) {
          await sort();
        }
      }
    }
    await sort();

    const nextId = await this.references.findNextPortfolioId();
    if (nextId === null || highestId >= nextId) {
      this.logger.warn(
        'Storage cleanup aborted: the storage does not match this database',
      );
      return null;
    }
    return orphans;
  }

  private findReferences(files: StoredFile[]): Promise<Map<number, string[]>> {
    return this.references.findReferences([
      ...new Set(files.map(({ portfolioId }) => portfolioId)),
    ]);
  }

  private async keepOrphans(files: StoredFile[]): Promise<StoredFile[]> {
    const references = await this.findReferences(files);
    return files.filter((file) =>
      isOrphan(file, references.get(file.portfolioId)),
    );
  }
}
