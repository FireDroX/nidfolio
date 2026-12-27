import type { ErrorTrackerService } from './services/error-tracker.service.js';

export const CRASH_FLUSH_MS = 2000;

export interface CrashableProcess {
  on(event: 'uncaughtException', listener: (error: Error) => void): unknown;
  exit(code: number): unknown;
}

export function installCrashReporter(
  tracker: ErrorTrackerService,
  processLike: CrashableProcess = process,
): void {
  if (!tracker.enabled) {
    return;
  }
  let isExiting = false;
  processLike.on('uncaughtException', (error) => {
    console.error(error);
    if (isExiting) {
      processLike.exit(1);
      return;
    }
    isExiting = true;
    tracker.captureUnexpected(error, 'process');
    void tracker.flush(CRASH_FLUSH_MS).then(() => processLike.exit(1));
  });
}
