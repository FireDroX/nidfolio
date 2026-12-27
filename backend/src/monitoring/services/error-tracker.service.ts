import { HttpException, Inject, Injectable, Logger } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { BACKEND_MANIFEST } from '../../common/paths.js';
import type { Origins } from '../../origins/origins.interface.js';
import {
  buildErrorEvent,
  buildReportEvent,
  type EventContext,
} from '../error-event.js';
import { BugsinkClientService } from './bugsink-client.service.js';

export const LIMIT_WINDOW_MS = 60_000;
export const MAX_EVENTS_PER_FINGERPRINT = 5;
export const MAX_EVENTS_PER_WINDOW = 60;
export const MAX_PENDING_ERRORS = 10;

function readRelease(): string {
  const manifest = JSON.parse(readFileSync(BACKEND_MANIFEST, 'utf8')) as {
    version: string;
  };
  return manifest.version;
}

@Injectable()
export class ErrorTrackerService {
  private readonly logger = new Logger(ErrorTrackerService.name);
  private readonly context: EventContext = {
    release: readRelease(),
    environment: process.env.NODE_ENV || 'development',
  };
  private readonly counts = new Map<string, number>();
  private windowEndsAt = 0;
  private admitted = 0;
  private pendingErrors = 0;

  constructor(
    private readonly client: BugsinkClientService,
    @Inject('Origins') private readonly origins: Origins,
  ) {}

  get enabled(): boolean {
    return this.client.enabled;
  }

  captureUnexpected(error: unknown, transaction: string): void {
    this.guard(() => {
      if (
        error instanceof HttpException ||
        this.pendingErrors >= MAX_PENDING_ERRORS
      ) {
        return;
      }
      const event = buildErrorEvent({ error, transaction, ...this.context });
      if (!this.admit(event.fingerprint.join('\n'))) {
        return;
      }
      this.pendingErrors += 1;
      void this.client.send(event).finally(() => {
        this.pendingErrors -= 1;
      });
    });
  }

  captureCrash(error: unknown): void {
    this.guard(() => {
      void this.client.send(
        buildErrorEvent({ error, transaction: 'process', ...this.context }),
      );
    });
  }

  captureReport({ id, reason }: { id: number; reason: string }): void {
    this.guard(() => {
      const adminUrl = new URL('/admin', this.origins.app).href;
      void this.client.send(
        buildReportEvent({ id, reason, adminUrl, ...this.context }),
      );
    });
  }

  flush(timeoutMs: number): Promise<void> {
    return this.client.flush(timeoutMs);
  }

  private guard(capture: () => void): void {
    if (!this.enabled) {
      return;
    }
    try {
      capture();
    } catch {
      this.logger.warn('An event could not be sent to error tracking');
    }
  }

  private admit(fingerprint: string): boolean {
    const now = performance.now();
    if (now >= this.windowEndsAt) {
      this.windowEndsAt = now + LIMIT_WINDOW_MS;
      this.admitted = 0;
      this.counts.clear();
    }
    const count = this.counts.get(fingerprint) ?? 0;
    if (
      count >= MAX_EVENTS_PER_FINGERPRINT ||
      this.admitted >= MAX_EVENTS_PER_WINDOW
    ) {
      return false;
    }
    this.counts.set(fingerprint, count + 1);
    this.admitted += 1;
    return true;
  }
}
