import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { errorReason } from '../../../common/error-reason.js';
import type { StorageService } from '../../services/storage.service.js';
import type { StorageReferenceRepository } from '../persistence/storage-reference.repository.js';

export const FIRST_CLEANUP_DELAY_MS = 10 * 60 * 1000;
export const CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000;
export const GRACE_PERIOD_MS = 24 * 60 * 60 * 1000;
export const CLEANUP_BATCH_SIZE = 500;
export const MAX_ORPHANS_PER_RUN = 10_000;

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

function isOrphan(
  { key, name }: StoredFile,
  references: string[] | undefined,
): boolean {
  if (references === undefined) {
    return true;
  }
  return (
    KNOWN_NAME.test(name) &&
    !references.some(
      (reference) => key === reference || key.startsWith(`${reference}/`),
    )
  );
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
    }
  }

  private async deleteOrphans(): Promise<void> {
    const orphans = await this.findOrphans();
    let deleted = 0;
    for (
      let start = 0;
      start < orphans.length && !this.stopping;
      start += CLEANUP_BATCH_SIZE
    ) {
      const batch = await this.keepOrphans(
        orphans.slice(start, start + CLEANUP_BATCH_SIZE),
      );
      await this.storage.deleteMany(batch.map(({ key }) => key));
      deleted += batch.length;
    }
    this.logger.log(`Storage cleanup: ${deleted} files deleted`);
  }

  private async findOrphans(): Promise<StoredFile[]> {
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

    for await (const { key, lastModified } of this.storage.listObjects(ROOT)) {
      if (this.stopping) {
        return [];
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
      return [];
    }
    return orphans;
  }

  private async keepOrphans(files: StoredFile[]): Promise<StoredFile[]> {
    const references = await this.references.findReferences([
      ...new Set(files.map(({ portfolioId }) => portfolioId)),
    ]);
    return files.filter((file) =>
      isOrphan(file, references.get(file.portfolioId)),
    );
  }
}
