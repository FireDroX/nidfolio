import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { open } from 'node:fs/promises';
import { extname } from 'node:path';
import { Worker } from 'node:worker_threads';
import { errorReason } from '../../common/error-reason.js';
import { CvServiceBusyException } from '../../common/exceptions/cv-imports/cv-service-busy.exception.js';
import { CvTooLargeException } from '../../common/exceptions/cv-imports/cv-too-large.exception.js';
import { CvTooManyPagesException } from '../../common/exceptions/cv-imports/cv-too-many-pages.exception.js';
import { CvTooMuchTextException } from '../../common/exceptions/cv-imports/cv-too-much-text.exception.js';
import { UnreadableCvException } from '../../common/exceptions/cv-imports/unreadable-cv.exception.js';
import { TurnQueue } from '../../common/turn-queue.js';
import {
  CV_TIMEOUT_MS,
  MAX_CV_BYTES,
  MAX_CV_CHARACTERS,
  MAX_CV_PAGES,
  MAX_LINK_LENGTH,
  MAX_WAITING_CVS,
  MAX_WORKER_BUFFER_BYTES,
  MAX_WORKER_HEAP_MB,
  MEMORY_CHECK_MS,
} from '../cv-imports.constants.js';
import type { CvContents } from '../cv-contents.interface.js';
import type { PdfTextOutcome, PdfTextTask } from '../pdf-text.worker.js';

export interface CvReadLimits {
  timeoutMs: number;
  maxHeapMb: number;
  maxBufferBytes: number;
}

const DEFAULT_LIMITS: CvReadLimits = {
  timeoutMs: CV_TIMEOUT_MS,
  maxHeapMb: MAX_WORKER_HEAP_MB,
  maxBufferBytes: MAX_WORKER_BUFFER_BYTES,
};
const EXTENSION = extname(import.meta.url);
const WORKER = new URL(`../pdf-text.worker${EXTENSION}`, import.meta.url);
const WORKER_FLAGS =
  EXTENSION === '.ts'
    ? [
        '--import',
        new URL('../../common/register-sources.ts', import.meta.url).href,
      ]
    : [];
const SIGNATURE_WINDOW = 1024;

async function checkFile(path: string): Promise<void> {
  const file = await open(path);
  try {
    const { size } = await file.stat();
    if (size > MAX_CV_BYTES) {
      throw new CvTooLargeException();
    }
    const { buffer, bytesRead } = await file.read(
      Buffer.alloc(SIGNATURE_WINDOW),
    );
    if (!buffer.subarray(0, bytesRead).includes('%PDF-')) {
      throw new UnreadableCvException();
    }
  } finally {
    await file.close();
  }
}

@Injectable()
export class PdfTextReaderService {
  private readonly logger = new Logger(PdfTextReaderService.name);
  private readonly turns = new TurnQueue(
    MAX_WAITING_CVS,
    () => new CvServiceBusyException(),
  );

  constructor(
    @Optional()
    @Inject('CvReadLimits')
    private readonly limits: CvReadLimits = DEFAULT_LIMITS,
  ) {}

  async read(path: string): Promise<CvContents> {
    await checkFile(path);
    const outcome = await this.turns.run(() => this.runWorker(path));
    switch (outcome.kind) {
      case 'read':
        return outcome.contents;
      case 'too_many_pages':
        throw new CvTooManyPagesException();
      case 'too_much_text':
        throw new CvTooMuchTextException();
      case 'unreadable':
        throw new UnreadableCvException();
    }
  }

  private async runWorker(path: string): Promise<PdfTextOutcome> {
    const task: PdfTextTask = {
      path,
      maxPages: MAX_CV_PAGES,
      maxCharacters: MAX_CV_CHARACTERS,
      maxLinkLength: MAX_LINK_LENGTH,
    };
    const worker = new Worker(WORKER, {
      workerData: task,
      env: {},
      execArgv: WORKER_FLAGS,
      stdout: true,
      stderr: true,
      resourceLimits: { maxOldGenerationSizeMb: this.limits.maxHeapMb },
    });
    worker.stdout.resume();
    worker.stderr.resume();
    let timer: NodeJS.Timeout | undefined;
    let poll: NodeJS.Timeout | undefined;
    let settled = false;
    try {
      return await new Promise<PdfTextOutcome>((resolve, reject) => {
        const stop = (reason: 'time' | 'memory') => {
          if (!settled) {
            settled = true;
            this.logger.warn(
              `The reading of a PDF was stopped: it took too much ${reason}`,
            );
            resolve({ kind: 'unreadable' });
          }
        };
        timer = setTimeout(() => stop('time'), this.limits.timeoutMs);
        poll = setInterval(() => {
          worker.getHeapStatistics().then(
            (statistics) => {
              if (statistics.external_memory > this.limits.maxBufferBytes) {
                stop('memory');
              }
            },
            () => undefined,
          );
        }, MEMORY_CHECK_MS);
        worker.once('message', resolve);
        worker.once('error', (error: NodeJS.ErrnoException) => {
          if (error.code === 'ERR_WORKER_OUT_OF_MEMORY') {
            stop('memory');
          } else {
            reject(new Error(`The PDF reader failed: ${errorReason(error)}`));
          }
        });
        worker.once('exit', () =>
          reject(new Error('The PDF reader stopped without an answer')),
        );
      });
    } finally {
      settled = true;
      clearTimeout(timer);
      clearInterval(poll);
      await worker.terminate();
    }
  }
}
