import { Logger } from '@nestjs/common';
import type { Response } from 'express';
import { PassThrough, Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { setImmediate } from 'node:timers/promises';
import { MemoryStorage } from '../../../test/support/memory-storage.js';
import { readZip } from '../../../test/support/read-zip.js';
import { ExportInProgressException } from '../../common/exceptions/account/export-in-progress.exception.js';
import { StorageUnavailableException } from '../../common/exceptions/storage/storage-unavailable.exception.js';
import type { CvImportVersionsService } from '../../cv-imports/services/cv-import-versions.service.js';
import type { CvSettingsService } from '../../cv-settings/services/cv-settings.service.js';
import type { FeedbackService } from '../../feedback/services/feedback.service.js';
import type { PortfoliosService } from '../../portfolios/services/portfolios.service.js';
import type { ProjectsService } from '../../projects/services/projects.service.js';
import type { User } from '../../users/entities/user.entity.js';
import { STORAGE_TIMEOUT_MS } from '../../storage/with-time-limit.js';
import type { UsersService } from '../../users/services/users.service.js';
import {
  AccountExportService,
  STALL_TIMEOUT_MS,
} from './account-export.service.js';
import type { ErrorTrackerService } from '../../monitoring/services/error-tracker.service.js';

const ACCOUNT = { id: 7, email: 'ada@example.org' } as User;
const AVATAR = 'portfolios/1/avatar-a.png';
const IMAGE = 'portfolios/1/projects/aaaaaaaaaaaaaaaa/image-b.webp';
const BUNDLE = 'portfolios/1/projects/aaaaaaaaaaaaaaaa/bundle-c';

class FakeResponse extends PassThrough {
  readonly headers: Record<string, string> = {};
  timeoutAfter: number | null = null;
  stall: () => void = () => undefined;

  set(headers: Record<string, string>): this {
    Object.assign(this.headers, headers);
    return this;
  }

  setTimeout(timeout: number, callback: () => void): this {
    this.timeoutAfter = timeout;
    this.stall = callback;
    return this;
  }
}

function endless(): Readable {
  const stream = new Readable({ read: () => undefined });
  stream.push('partial');
  return stream;
}

describe('AccountExportService', () => {
  const findOauthAccounts = vi.fn();
  const findOwn = vi.fn();
  const captureUnexpected = vi.fn();
  const findFeedback = vi.fn();
  const findVersion = vi.fn();
  const findCvSettings = vi.fn();
  let storage: MemoryStorage;
  let service: AccountExportService;

  beforeEach(async () => {
    captureUnexpected.mockReset();
    findOauthAccounts.mockReset().mockResolvedValue([]);
    findFeedback.mockReset().mockResolvedValue([]);
    findVersion.mockReset().mockResolvedValue(null);
    findCvSettings.mockReset().mockResolvedValue(null);
    findOwn.mockReset().mockResolvedValue({
      id: 1,
      username: 'ada',
      avatarKey: AVATAR,
      template: { slug: 'minimal' },
    });
    storage = new MemoryStorage();
    for (const [key, content] of [
      [AVATAR, 'avatar'],
      [IMAGE, 'image'],
      [`${BUNDLE}/index.html`, 'index'],
      [`${BUNDLE}/levels/1.json`, 'level'],
    ]) {
      await storage.upload(key, Buffer.from(content), 'text/plain');
    }
    service = new AccountExportService(
      { findOauthAccounts } as unknown as UsersService,
      {
        findOwn,
        getContent: () =>
          Promise.resolve({ links: [], pathSteps: [], skills: [] }),
      } as unknown as PortfoliosService,
      {
        findAll: () =>
          Promise.resolve([
            {
              publicId: 'aaaaaaaaaaaaaaaa',
              imageKey: IMAGE,
              bundleKey: BUNDLE,
            },
          ]),
      } as unknown as ProjectsService,
      storage,
      { captureUnexpected } as unknown as ErrorTrackerService,
      { findOwn: findFeedback } as unknown as FeedbackService,
      { findOwn: findVersion } as unknown as CvImportVersionsService,
      { findStored: findCvSettings } as unknown as CvSettingsService,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function open() {
    const response = new FakeResponse();
    const send = () => service.send(ACCOUNT, response as unknown as Response);
    return { response, send };
  }

  async function download(): Promise<Map<string, Buffer>> {
    const { response, send } = open();
    const [archive] = await Promise.all([buffer(response), send()]);
    return readZip(archive);
  }

  function logged() {
    return vi.spyOn(Logger.prototype, 'error').mockReturnValue();
  }

  async function until(condition: () => boolean): Promise<void> {
    while (!condition()) {
      await setImmediate();
    }
  }

  function fakeTimers(): void {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  }

  function never<T>(): Promise<T> {
    return new Promise<T>(() => undefined);
  }

  it('sends the data first, then the files', async () => {
    const { response, send } = open();
    const [archive] = await Promise.all([buffer(response), send()]);
    const entries = await readZip(archive);
    expect([...entries.keys()]).toEqual([
      'data.json',
      'images/avatar.png',
      'images/projects/aaaaaaaaaaaaaaaa.webp',
      'projects/aaaaaaaaaaaaaaaa/index.html',
      'projects/aaaaaaaaaaaaaaaa/levels/1.json',
    ]);
    expect(entries.get('images/avatar.png')!.toString()).toBe('avatar');
    expect(entries.get('data.json')!.toString()).toContain(
      '\n  "account": {\n    "email": "ada@example.org"',
    );
    expect(response.headers['Content-Type']).toBe('application/zip');
    expect(response.headers['Content-Disposition']).toMatch(
      /^attachment; filename="export-\d{4}-\d{2}-\d{2}\.zip"$/,
    );
    expect(response.timeoutAfter).toBe(STALL_TIMEOUT_MS);
  });

  it('puts the previous version of the account in the data', async () => {
    findVersion.mockResolvedValue({
      appliedAt: new Date('2026-12-30T12:00:00Z'),
      expiresAt: new Date('2027-01-06T12:00:00Z'),
      content: { profile: { location: 'Lyon' } },
      applied: { profile: 'a-hash', projects: [] },
    });
    const entries = await download();
    expect(JSON.parse(entries.get('data.json')!.toString())).toMatchObject({
      previousVersion: {
        appliedAt: '2026-12-30T12:00:00.000Z',
        expiresAt: '2027-01-06T12:00:00.000Z',
        content: { profile: { location: 'Lyon' } },
        addedProjects: [],
      },
    });
    expect(findVersion).toHaveBeenCalledWith(ACCOUNT.id);
  });

  it('puts the CV settings of the portfolio in the data', async () => {
    const cvSettings = { title: null, phone: '06 12 34 56 78', projects: [] };
    findCvSettings.mockResolvedValue(cvSettings);
    const entries = await download();
    expect(findCvSettings).toHaveBeenCalledExactlyOnceWith(1);
    expect(JSON.parse(entries.get('data.json')!.toString())).toMatchObject({
      portfolio: { cvSettings },
    });
  });

  it('puts the feedback messages of the account in the data', async () => {
    findFeedback.mockResolvedValue([
      { id: 3, userId: 7, page: '/projects', message: 'Stuck here' },
    ]);
    const entries = await download();
    expect(findFeedback).toHaveBeenCalledExactlyOnceWith(ACCOUNT.id);
    expect(JSON.parse(entries.get('data.json')!.toString())).toMatchObject({
      feedback: [{ page: '/projects', message: 'Stuck here' }],
    });
  });

  it('opens one stored file at a time', async () => {
    const openStream = storage.openStream.bind(storage);
    const opened: Readable[] = [];
    vi.spyOn(storage, 'openStream').mockImplementation(async (key) => {
      expect(opened.every((stream) => stream.readableEnded)).toBe(true);
      const stream = await openStream(key);
      opened.push(stream);
      return stream;
    });
    await download();
    expect(opened).toHaveLength(4);
  });

  it('reports the missing files and keeps the rest', async () => {
    storage.objects.delete(AVATAR);
    storage.objects.delete(`${BUNDLE}/index.html`);
    storage.objects.delete(`${BUNDLE}/levels/1.json`);
    const entries = await download();
    expect([...entries.keys()]).toEqual([
      'data.json',
      'images/projects/aaaaaaaaaaaaaaaa.webp',
      'missing-files.json',
    ]);
    expect(JSON.parse(entries.get('missing-files.json')!.toString())).toEqual([
      'projects/aaaaaaaaaaaaaaaa/',
      'images/avatar.png',
    ]);
  });

  it('refuses a second export until the first one is over', async () => {
    const first = open();
    const running = first.send();
    await expect(open().send()).rejects.toBeInstanceOf(
      ExportInProgressException,
    );
    await Promise.all([buffer(first.response), running]);
    expect((await download()).size).toBe(5);
  });

  it('fails before any header and releases the account', async () => {
    vi.spyOn(storage, 'listKeys').mockRejectedValueOnce(
      new StorageUnavailableException(),
    );
    const { response, send } = open();
    await expect(send()).rejects.toBeInstanceOf(StorageUnavailableException);
    expect(response.headers).toEqual({});
    expect(response.destroyed).toBe(false);
    expect((await download()).size).toBe(5);
  });

  it.each([
    [
      'cannot be opened',
      () => Promise.reject(new StorageUnavailableException()),
    ],
    [
      'breaks while it is read',
      () =>
        Promise.resolve(
          new Readable({
            read() {
              this.destroy(
                Object.assign(new Error(AVATAR), {
                  name: 'StorageUnavailableException',
                }),
              );
            },
          }),
        ),
    ],
  ])('breaks the download when a file %s', async (_case, fail) => {
    const log = logged();
    vi.spyOn(storage, 'openStream').mockImplementationOnce(fail);
    const { response, send } = open();
    const received = expect(buffer(response)).rejects.toThrow();
    await send();
    await received;
    expect(response.destroyed).toBe(true);
    expect(log.mock.calls).toEqual([
      ['Export interrupted: StorageUnavailableException'],
    ]);
    expect(captureUnexpected).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ name: 'StorageUnavailableException' }),
      'GET /api/account/export',
    );
    expect((await download()).size).toBe(5);
  });

  it.each([
    ['the client leaves', (response: FakeResponse) => response.destroy()],
    ['the client stalls', (response: FakeResponse) => response.stall()],
  ])('stops reading when %s', async (_case, interrupt) => {
    const log = logged();
    const source = endless();
    const openStream = vi
      .spyOn(storage, 'openStream')
      .mockResolvedValueOnce(source);
    const { response, send } = open();
    const running = send();
    response.resume();
    await until(() => source.readableFlowing === true);
    interrupt(response);
    await running;
    expect(source.destroyed).toBe(true);
    expect(openStream).toHaveBeenCalledTimes(1);
    expect(log).not.toHaveBeenCalled();
    expect(captureUnexpected).not.toHaveBeenCalled();
    expect((await download()).size).toBe(5);
  });

  it('destroys a file opened after the client left', async () => {
    const log = logged();
    const source = endless();
    const { response, send } = open();
    const openStream = vi
      .spyOn(storage, 'openStream')
      .mockImplementationOnce(async () => {
        response.destroy();
        await setImmediate();
        return source;
      });
    await send();
    await until(() => source.destroyed);
    expect(openStream).toHaveBeenCalledTimes(1);
    expect(log).not.toHaveBeenCalled();
  });

  it('opens nothing when the client leaves before the archive', async () => {
    const { response, send } = open();
    findOauthAccounts.mockImplementationOnce(() => {
      response.destroy();
      return Promise.resolve([]);
    });
    const openStream = vi.spyOn(storage, 'openStream');
    await send();
    expect(openStream).not.toHaveBeenCalled();
    expect((await download()).size).toBe(5);
  });

  it('gives up on a listing that never answers', async () => {
    fakeTimers();
    const listKeys = vi.spyOn(storage, 'listKeys').mockReturnValueOnce(never());
    const { response, send } = open();
    const failed = expect(send()).rejects.toBeInstanceOf(
      StorageUnavailableException,
    );
    await until(() => listKeys.mock.calls.length === 1);
    await expect(open().send()).rejects.toBeInstanceOf(
      ExportInProgressException,
    );
    await vi.advanceTimersByTimeAsync(STORAGE_TIMEOUT_MS);
    await failed;
    expect(response.headers).toEqual({});
    expect((await download()).size).toBe(5);
  });

  it('gives up on a file that never opens', async () => {
    fakeTimers();
    const log = logged();
    const openStream = vi
      .spyOn(storage, 'openStream')
      .mockReturnValueOnce(never());
    const { response, send } = open();
    const running = send();
    const received = expect(buffer(response)).rejects.toThrow();
    await until(() => openStream.mock.calls.length === 1);
    await vi.advanceTimersByTimeAsync(STORAGE_TIMEOUT_MS);
    await running;
    await received;
    expect(response.destroyed).toBe(true);
    expect(log.mock.calls).toEqual([
      ['Export interrupted: StorageUnavailableException'],
    ]);
    expect((await download()).size).toBe(5);
  });

  it.each([
    ['the client leaves', (response: FakeResponse) => response.destroy()],
    ['the client stalls', (response: FakeResponse) => response.stall()],
  ])(
    'releases the account when %s before a file opens',
    async (_case, interrupt) => {
      const log = logged();
      const source = endless();
      const opening = Promise.withResolvers<Readable>();
      const openStream = vi
        .spyOn(storage, 'openStream')
        .mockReturnValueOnce(opening.promise);
      const { response, send } = open();
      const running = send();
      response.resume();
      await until(() => openStream.mock.calls.length === 1);
      interrupt(response);
      await running;
      expect(log).not.toHaveBeenCalled();
      expect((await download()).size).toBe(5);
      opening.resolve(source);
      await until(() => source.destroyed);
    },
  );

  it('releases the account when the client leaves during a listing', async () => {
    const listKeys = vi.spyOn(storage, 'listKeys').mockReturnValueOnce(never());
    const openStream = vi.spyOn(storage, 'openStream');
    const { response, send } = open();
    const running = send();
    await until(() => listKeys.mock.calls.length === 1);
    response.destroy();
    await running;
    expect(openStream).not.toHaveBeenCalled();
    expect((await download()).size).toBe(5);
  });

  it('releases the account of a client already gone', async () => {
    vi.spyOn(storage, 'listKeys').mockReturnValueOnce(never());
    const { response, send } = open();
    response.destroy();
    await setImmediate();
    await send();
    expect((await download()).size).toBe(5);
  });
});
