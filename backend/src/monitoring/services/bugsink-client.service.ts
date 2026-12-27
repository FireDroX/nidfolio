import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { errorReason } from '../../common/error-reason.js';
import { type BugsinkDsn, parseBugsinkDsn } from '../bugsink-dsn.js';
import type { BugsinkEvent } from '../error-event.js';

export const SEND_TIMEOUT_MS = 5000;

@Injectable()
export class BugsinkClientService implements OnModuleInit {
  private readonly logger = new Logger(BugsinkClientService.name);
  private readonly pending = new Set<Promise<void>>();
  private dsn: BugsinkDsn | null = null;
  private isFailing = false;

  constructor(private readonly config: ConfigService) {}

  get enabled(): boolean {
    return this.dsn !== null;
  }

  onModuleInit(): void {
    const value = this.config.get<string>('BUGSINK_DSN')?.trim();
    if (!value) {
      return;
    }
    this.dsn = parseBugsinkDsn(value);
    if (!this.dsn) {
      this.logger.warn('BUGSINK_DSN is not a valid DSN: error tracking is off');
    }
  }

  send(event: BugsinkEvent): Promise<void> {
    if (!this.dsn) {
      return Promise.resolve();
    }
    const sending: Promise<void> = this.post(this.dsn, event).then(
      (failure) => {
        this.pending.delete(sending);
        if (failure !== null && !this.isFailing) {
          this.logger.warn(`Error tracking unavailable: ${failure}`);
        }
        this.isFailing = failure !== null;
      },
    );
    this.pending.add(sending);
    return sending;
  }

  flush(timeoutMs: number): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, timeoutMs);
      void Promise.all(this.pending).then(() => {
        clearTimeout(timer);
        resolve();
      });
    });
  }

  private async post(
    { endpoint, publicKey }: BugsinkDsn,
    event: BugsinkEvent,
  ): Promise<string | null> {
    try {
      const payload = JSON.stringify(event);
      const envelope = [
        JSON.stringify({
          event_id: event.event_id,
          sent_at: new Date().toISOString(),
        }),
        JSON.stringify({
          type: 'event',
          length: Buffer.byteLength(payload),
          content_type: 'application/json',
        }),
        payload,
      ].join('\n');
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-sentry-envelope',
          'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${publicKey}, sentry_client=server/${event.release}`,
        },
        body: envelope,
        redirect: 'error',
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
      await response.body?.cancel();
      return response.ok ? null : `status ${response.status}`;
    } catch (error) {
      if (error instanceof DOMException) {
        return error.name;
      }
      return errorReason((error as Error).cause ?? error);
    }
  }
}
