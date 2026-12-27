import { EventEmitter } from 'node:events';
import {
  CRASH_FLUSH_MS,
  type CrashableProcess,
  installCrashReporter,
} from './crash-reporter.js';
import type { ErrorTrackerService } from './services/error-tracker.service.js';

describe('installCrashReporter', () => {
  const captureUnexpected = vi.fn();
  const flush = vi.fn();
  const tracker = { enabled: true, captureUnexpected, flush };
  const exit = vi.fn();
  let processLike: EventEmitter & CrashableProcess;

  function install(): void {
    installCrashReporter(
      tracker as unknown as ErrorTrackerService,
      processLike,
    );
  }

  beforeEach(() => {
    vi.resetAllMocks();
    tracker.enabled = true;
    processLike = Object.assign(new EventEmitter(), { exit });
    vi.spyOn(console, 'error').mockReturnValue();
  });

  afterEach(() => vi.restoreAllMocks());

  it('leaves the behaviour of Node alone when tracking is off', () => {
    tracker.enabled = false;
    install();
    expect(processLike.listenerCount('uncaughtException')).toBe(0);
  });

  it('prints and sends a crash, then exits once it is sent', async () => {
    const flushed = Promise.withResolvers<void>();
    flush.mockReturnValue(flushed.promise);
    install();
    const error = new Error('boom');
    processLike.emit('uncaughtException', error);
    expect(console.error).toHaveBeenCalledWith(error);
    expect(captureUnexpected).toHaveBeenCalledWith(error, 'process');
    expect(flush).toHaveBeenCalledWith(CRASH_FLUSH_MS);
    expect(exit).not.toHaveBeenCalled();
    flushed.resolve();
    await flushed.promise;
    expect(exit).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('exits at once on a second crash', () => {
    flush.mockReturnValue(new Promise(() => undefined));
    install();
    processLike.emit('uncaughtException', new Error('first'));
    processLike.emit('uncaughtException', new Error('second'));
    expect(captureUnexpected).toHaveBeenCalledOnce();
    expect(exit).toHaveBeenCalledExactlyOnceWith(1);
  });
});
