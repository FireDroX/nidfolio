import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Response } from 'express';
import type { PassThrough, Readable } from 'node:stream';
import { finished, pipeline } from 'node:stream/promises';
import { ZipFile } from 'yazl';
import { errorReason } from '../../common/error-reason.js';
import { ExportInProgressException } from '../../common/exceptions/account/export-in-progress.exception.js';
import { StorageObjectNotFoundException } from '../../common/exceptions/storage/storage-object-not-found.exception.js';
import { CvImportVersionsService } from '../../cv-imports/services/cv-import-versions.service.js';
import { CvSettingsService } from '../../cv-settings/services/cv-settings.service.js';
import { FeedbackService } from '../../feedback/services/feedback.service.js';
import { ErrorTrackerService } from '../../monitoring/services/error-tracker.service.js';
import { PortfoliosService } from '../../portfolios/services/portfolios.service.js';
import { ProjectsService } from '../../projects/services/projects.service.js';
import type { StorageService } from '../../storage/services/storage.service.js';
import { withTimeLimit } from '../../storage/with-time-limit.js';
import type { User } from '../../users/entities/user.entity.js';
import { UsersService } from '../../users/services/users.service.js';
import {
  type ExportedPortfolio,
  toAccountExport,
  toAvatarPath,
  toBundlePath,
  toProjectImagePath,
} from '../mappers/account-export.mapper.js';

export const STALL_TIMEOUT_MS = 60_000;

const CLIENT_LEFT = 'ERR_STREAM_PREMATURE_CLOSE';

interface StoredEntry {
  key: string;
  name: string;
}

interface ArchiveContent {
  exportedAt: Date;
  data: object;
  files: StoredEntry[];
  missing: string[];
}

function toJson(value: object): Buffer {
  return Buffer.from(JSON.stringify(value, null, 2));
}

@Injectable()
export class AccountExportService {
  private readonly logger = new Logger(AccountExportService.name);
  private readonly running = new Set<number>();

  constructor(
    private readonly users: UsersService,
    private readonly portfolios: PortfoliosService,
    private readonly projects: ProjectsService,
    @Inject('StorageService') private readonly storage: StorageService,
    private readonly tracker: ErrorTrackerService,
    private readonly feedback: FeedbackService,
    private readonly cvVersions: CvImportVersionsService,
    private readonly cvSettings: CvSettingsService,
  ) {}

  async send(account: User, response: Response): Promise<void> {
    if (this.running.has(account.id)) {
      throw new ExportInProgressException();
    }
    this.running.add(account.id);
    const departure = new AbortController();
    finished(response).catch(() => departure.abort());
    try {
      const content = await this.collect(account, departure.signal);
      if (!response.destroyed) {
        await this.stream(content, response);
      }
    } catch (error) {
      if (error !== departure.signal.reason) {
        throw error;
      }
    } finally {
      this.running.delete(account.id);
    }
  }

  private async collect(
    account: User,
    signal: AbortSignal,
  ): Promise<ArchiveContent> {
    const exportedAt = new Date();
    const signInMethods = await this.users.findOauthAccounts(account.id);
    const exported = await this.findPortfolio(account.id);
    const feedback = await this.feedback.findOwn(account.id);
    const previousVersion = await this.cvVersions.findOwn(account.id);
    const { files, missing } = await this.findFiles(exported, signal);
    return {
      exportedAt,
      data: toAccountExport(
        exportedAt,
        account,
        signInMethods,
        exported,
        feedback,
        previousVersion,
      ),
      files,
      missing,
    };
  }

  private async findPortfolio(
    userId: number,
  ): Promise<ExportedPortfolio | null> {
    const portfolio = await this.portfolios.findOwn(userId);
    return (
      portfolio && {
        portfolio,
        ...(await this.portfolios.getContent(portfolio.id)),
        cvSettings: await this.cvSettings.findStored(portfolio.id),
        projects: await this.projects.findAll(portfolio.id),
      }
    );
  }

  private async findFiles(
    exported: ExportedPortfolio | null,
    signal: AbortSignal,
  ): Promise<Pick<ArchiveContent, 'files' | 'missing'>> {
    const images: StoredEntry[] = [];
    const bundles: StoredEntry[] = [];
    const missing: string[] = [];
    const avatarKey = exported?.portfolio.avatarKey;
    if (avatarKey) {
      images.push({ key: avatarKey, name: toAvatarPath(avatarKey) });
    }
    for (const { publicId, imageKey, bundleKey } of exported?.projects ?? []) {
      if (imageKey !== null) {
        images.push({
          key: imageKey,
          name: toProjectImagePath(publicId, imageKey),
        });
      }
      if (bundleKey !== null) {
        const folder = `${bundleKey}/`;
        const keys = await withTimeLimit(this.storage.listKeys(folder), signal);
        if (keys.length === 0) {
          missing.push(toBundlePath(publicId));
        }
        bundles.push(
          ...keys.map((key) => ({
            key,
            name: toBundlePath(publicId) + key.slice(folder.length),
          })),
        );
      }
    }
    return { files: [...images, ...bundles], missing };
  }

  private async stream(
    { exportedAt, data, files, missing }: ArchiveContent,
    response: Response,
  ): Promise<void> {
    const zip = new ZipFile();
    const output = zip.outputStream as PassThrough;
    zip.on('error', (error: Error) => output.destroy(error));
    const day = exportedAt.toISOString().slice(0, 10);
    response.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="export-${day}.zip"`,
    });
    response.setTimeout(STALL_TIMEOUT_MS, () => response.destroy());
    const delivery = new AbortController();
    const delivered = pipeline(output, response);
    delivered.catch((error: unknown) => delivery.abort(error));
    try {
      zip.addBuffer(toJson(data), 'data.json');
      const lost = [...missing];
      for (const file of files) {
        if (!(await this.append(zip, file, delivery.signal))) {
          lost.push(file.name);
        }
      }
      if (lost.length > 0) {
        zip.addBuffer(toJson(lost), 'missing-files.json');
      }
      zip.end();
      await delivered;
    } catch (error) {
      const cause: unknown = delivery.signal.aborted
        ? delivery.signal.reason
        : error;
      const reason = errorReason(cause);
      response.destroy();
      if (reason !== CLIENT_LEFT) {
        this.logger.error(`Export interrupted: ${reason}`);
        this.tracker.captureUnexpected(cause, 'GET /api/account/export');
      }
    }
  }

  private async append(
    zip: ZipFile,
    { key, name }: StoredEntry,
    signal: AbortSignal,
  ): Promise<boolean> {
    let source: Readable;
    try {
      source = await withTimeLimit(
        this.storage.openStream(key),
        signal,
        (late) => late.destroy(),
      );
    } catch (error) {
      if (error instanceof StorageObjectNotFoundException) {
        return false;
      }
      throw error;
    }
    const stop = () => source.destroy();
    signal.addEventListener('abort', stop);
    try {
      signal.throwIfAborted();
      zip.addReadStream(source, name);
      await finished(source);
      return true;
    } finally {
      signal.removeEventListener('abort', stop);
      stop();
    }
  }
}
