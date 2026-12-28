import {
  InternalServerErrorException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Origins } from '../../origins/origins.interface.js';
import type { BugsinkEvent } from '../error-event.js';
import type { BugsinkClientService } from './bugsink-client.service.js';
import {
  ErrorTrackerService,
  LIMIT_WINDOW_MS,
  MAX_EVENTS_PER_FINGERPRINT,
  MAX_EVENTS_PER_WINDOW,
  MAX_PENDING_ERRORS,
} from './error-tracker.service.js';

const { version } = JSON.parse(
  readFileSync(
    path.resolve(import.meta.dirname, '../../../package.json'),
    'utf8',
  ),
) as { version: string };

describe('ErrorTrackerService', () => {
  const send = vi.fn<(event: BugsinkEvent) => Promise<void>>();
  const flush = vi.fn();
  const client = { enabled: true, send, flush };
  let now: number;
  let tracker: ErrorTrackerService;

  const sent = () => send.mock.calls.map(([event]) => event);

  async function capture(transaction: string, times = 1): Promise<void> {
    for (let index = 0; index < times; index += 1) {
      tracker.captureUnexpected(new Error('boom'), transaction);
      await Promise.resolve();
      await Promise.resolve();
    }
  }

  beforeEach(() => {
    send.mockReset().mockResolvedValue(undefined);
    client.enabled = true;
    now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    tracker = new ErrorTrackerService(
      client as unknown as BugsinkClientService,
      { app: new URL('https://app.example.org') } as Origins,
    );
  });

  afterEach(() => vi.restoreAllMocks());

  it('sends an unexpected error with the version and the environment', async () => {
    await capture('GET /things');
    expect(sent()).toEqual([
      expect.objectContaining({
        release: version,
        environment: 'test',
        transaction: 'GET /things',
      }),
    ]);
  });

  it.each([
    new NotFoundException(),
    new ServiceUnavailableException(),
    new InternalServerErrorException(),
  ])('ignores the deliberate answer %s', (error) => {
    tracker.captureUnexpected(error, 'GET /things');
    expect(send).not.toHaveBeenCalled();
  });

  it('does nothing when tracking is off', () => {
    client.enabled = false;
    tracker.captureUnexpected(new Error('boom'), 'GET /things');
    tracker.captureCrash(new Error('boom'));
    tracker.captureReport({ id: 1, reason: 'other' });
    expect(tracker.enabled).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it('limits one repeated error, then starts over the next minute', async () => {
    await capture('GET /things', MAX_EVENTS_PER_FINGERPRINT + 20);
    expect(send).toHaveBeenCalledTimes(MAX_EVENTS_PER_FINGERPRINT);
    now += LIMIT_WINDOW_MS - 1;
    await capture('GET /things');
    expect(send).toHaveBeenCalledTimes(MAX_EVENTS_PER_FINGERPRINT);
    now += 1;
    await capture('GET /things');
    expect(send).toHaveBeenCalledTimes(MAX_EVENTS_PER_FINGERPRINT + 1);
  });

  it('limits all errors of a minute, but no report', async () => {
    for (let index = 0; index < MAX_EVENTS_PER_WINDOW + 5; index += 1) {
      await capture(`GET /things/${index}`);
    }
    expect(send).toHaveBeenCalledTimes(MAX_EVENTS_PER_WINDOW);
    tracker.captureReport({ id: 1, reason: 'other' });
    expect(send).toHaveBeenCalledTimes(MAX_EVENTS_PER_WINDOW + 1);
  });

  it('drops errors while too many are still being sent', async () => {
    const answers: (() => void)[] = [];
    send.mockImplementation(
      () => new Promise<void>((resolve) => answers.push(resolve)),
    );
    for (let index = 0; index < MAX_PENDING_ERRORS + 3; index += 1) {
      tracker.captureUnexpected(new Error('boom'), `GET /things/${index}`);
    }
    expect(send).toHaveBeenCalledTimes(MAX_PENDING_ERRORS);
    tracker.captureReport({ id: 1, reason: 'other' });
    expect(send).toHaveBeenCalledTimes(MAX_PENDING_ERRORS + 1);
    answers[0]();
    await new Promise((resolve) => setImmediate(resolve));
    tracker.captureUnexpected(new Error('boom'), 'GET /later');
    expect(send).toHaveBeenCalledTimes(MAX_PENDING_ERRORS + 2);
  });

  it('sends a crash whatever the limits and the kind of error', () => {
    send.mockReturnValue(new Promise(() => undefined));
    for (let index = 0; index < MAX_PENDING_ERRORS + 1; index += 1) {
      tracker.captureUnexpected(new Error('boom'), 'process');
    }
    send.mockClear();
    tracker.captureCrash(new Error('boom'));
    tracker.captureCrash(new ServiceUnavailableException());
    expect(sent()).toEqual([
      expect.objectContaining({ level: 'error', transaction: 'process' }),
      expect.objectContaining({ level: 'error', transaction: 'process' }),
    ]);
  });

  it('links a report to the admin page', () => {
    tracker.captureReport({ id: 12, reason: 'malware' });
    expect(sent()[0].logentry).toEqual({
      formatted: 'Report #12: malware - https://app.example.org/admin',
    });
  });

  it('never throws', () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockReturnValue();
    const hostile = new Error('boom');
    Object.defineProperty(hostile, 'name', {
      get: () => {
        throw new Error('hostile');
      },
    });
    expect(() =>
      tracker.captureUnexpected(hostile, 'GET /things'),
    ).not.toThrow();
    send.mockImplementation(() => {
      throw new Error('broken');
    });
    expect(() =>
      tracker.captureReport({ id: 1, reason: 'other' }),
    ).not.toThrow();
    expect(warn.mock.calls).toEqual([
      ['An event could not be sent to error tracking'],
      ['An event could not be sent to error tracking'],
    ]);
  });

  it('flushes what the client is still sending', async () => {
    await tracker.flush(2000);
    expect(flush).toHaveBeenCalledWith(2000);
  });
});
