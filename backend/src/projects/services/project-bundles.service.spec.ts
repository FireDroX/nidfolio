import { stat, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { Logger } from '@nestjs/common';
import { fakeUpload, fileForm } from '../../../test/support/multipart.js';
import { MemoryStorage } from '../../../test/support/memory-storage.js';
import { buildZip } from '../../../test/support/zip-builder.js';
import { ArchivesService } from '../../archives/services/archives.service.js';
import { ArchiveTooLargeException } from '../../common/exceptions/archives/archive-too-large.exception.js';
import { StorageLimitReachedException } from '../../common/exceptions/projects/storage-limit-reached.exception.js';
import { UploadExpiredException } from '../../common/exceptions/projects/upload-expired.exception.js';
import { UploadInProgressException } from '../../common/exceptions/projects/upload-in-progress.exception.js';
import { StorageUnavailableException } from '../../common/exceptions/storage/storage-unavailable.exception.js';
import { MAX_UPLOAD_MS } from '../../common/uploads/file-receiver.js';
import type { PortfoliosService } from '../../portfolios/services/portfolios.service.js';
import { STORAGE_TIMEOUT_MS } from '../../storage/with-time-limit.js';
import type { Project } from '../entities/project.entity.js';
import type { ProjectRepository } from '../persistence/project.repository.js';
import type { GithubImportsService } from './github-imports.service.js';
import { ProjectBundlesService } from './project-bundles.service.js';

const PUBLIC_ID = 'abcdefgh12345678';
const OLD = `portfolios/1/projects/${PUBLIC_ID}/bundle-old`;
const ZIP = fileForm(buildZip([{ name: 'index.html', content: 'new' }]));
const PROJECT = {
  publicId: PUBLIC_ID,
  bundleKey: OLD,
  bundleBytes: '3',
} as Project;

describe('ProjectBundlesService', () => {
  const projects = {
    findAll: vi.fn(),
    findPlan: vi.fn(),
    replaceBundle: vi.fn(),
  };
  const portfolios = { getOwn: vi.fn() };
  const imports = { downloadRepository: vi.fn() };
  let storage: MemoryStorage;
  let service: ProjectBundlesService;

  function replace(body = ZIP) {
    return service.replace(1, PUBLIC_ID, fakeUpload(body));
  }

  function keys(): string[] {
    return [...storage.objects.keys()].sort();
  }

  beforeEach(async () => {
    vi.resetAllMocks();
    storage = new MemoryStorage();
    await storage.upload(`${OLD}/index.html`, Buffer.from('old'), 'text/html');
    portfolios.getOwn.mockResolvedValue({ id: 1, username: 'ada' });
    projects.findAll.mockResolvedValue([PROJECT]);
    projects.findPlan.mockResolvedValue({
      maxBundleBytes: '1000',
      maxStorageBytes: '1000',
    });
    projects.replaceBundle.mockResolvedValue({
      project: PROJECT,
      previousKey: OLD,
    });
    service = new ProjectBundlesService(
      projects as unknown as ProjectRepository,
      portfolios as unknown as PortfoliosService,
      new ArchivesService(storage),
      imports as unknown as GithubImportsService,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function uploadLasting(milliseconds: number) {
    vi.useFakeTimers({ toFake: ['Date'] });
    const upload = storage.uploadFile.bind(storage);
    vi.spyOn(storage, 'uploadFile').mockImplementation(async (...file) => {
      await upload(...file);
      vi.setSystemTime(Date.now() + milliseconds);
    });
  }

  it('refuses to save an upload that began too long ago', async () => {
    uploadLasting(MAX_UPLOAD_MS + 1);
    await expect(replace()).rejects.toThrow(UploadExpiredException);
    expect(projects.replaceBundle).not.toHaveBeenCalled();
    expect(keys()).toEqual([`${OLD}/index.html`]);
  });

  it('stops writing files once the upload began too long ago', async () => {
    uploadLasting(MAX_UPLOAD_MS + 1);
    const site = fileForm(
      buildZip([
        { name: 'index.html', content: 'new' },
        { name: 'a.js', content: 'a' },
        { name: 'b.js', content: 'b' },
      ]),
    );
    await expect(replace(site)).rejects.toMatchObject({ status: 503 });
    expect(storage.sources).toHaveLength(1);
    expect(projects.replaceBundle).not.toHaveBeenCalled();
    expect(keys()).toEqual([`${OLD}/index.html`]);
  });

  it('saves an upload that is just within the limit', async () => {
    uploadLasting(MAX_UPLOAD_MS);
    await expect(replace()).resolves.toBeDefined();
    expect(projects.replaceBundle).toHaveBeenCalledOnce();
  });

  it('frees the place when the storage never answers an upload', async () => {
    const late = Promise.withResolvers<void>();
    const written: string[] = [];
    const silenced = vi
      .spyOn(storage, 'uploadFile')
      .mockImplementationOnce(async (key) => {
        await late.promise;
        await storage.upload(key, Buffer.from('new'), 'text/html');
        written.push(key);
      });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const failed = expect(replace()).rejects.toThrow(
      StorageUnavailableException,
    );
    await vi.waitFor(() => expect(silenced).toHaveBeenCalled());
    await expect(replace()).rejects.toThrow(UploadInProgressException);
    await vi.advanceTimersByTimeAsync(STORAGE_TIMEOUT_MS);
    await failed;
    expect(projects.replaceBundle).not.toHaveBeenCalled();
    expect(keys()).toEqual([`${OLD}/index.html`]);

    late.resolve();
    await vi.waitFor(() => {
      expect(written).toHaveLength(1);
      expect(keys()).toEqual([`${OLD}/index.html`]);
    });

    await expect(replace()).resolves.toBeDefined();
  });

  it('frees the place when the storage never answers the removal of the old files', async () => {
    const listing = vi
      .spyOn(storage, 'listKeys')
      .mockImplementation(() => new Promise<never>(() => undefined));
    const log = vi.spyOn(Logger.prototype, 'error').mockReturnValue();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const done = expect(replace()).resolves.toBeDefined();
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      await vi.waitFor(() => expect(listing).toHaveBeenCalledTimes(attempt));
      await vi.advanceTimersByTimeAsync(STORAGE_TIMEOUT_MS);
    }
    await done;
    expect(log).toHaveBeenCalledExactlyOnceWith(
      'The files of a discarded bundle could not be deleted',
    );
    listing.mockRestore();
    await expect(replace()).resolves.toBeDefined();
  });

  it('deletes the previous files once the new ones are confirmed', async () => {
    projects.replaceBundle.mockImplementation(() => {
      expect(keys()).toHaveLength(2);
      return Promise.resolve({ project: PROJECT, previousKey: OLD });
    });
    await replace();
    expect(keys()).toEqual([expect.not.stringContaining('bundle-old')]);
  });

  it('succeeds when the previous files cannot be deleted', async () => {
    vi.spyOn(storage, 'listKeys').mockRejectedValue(new Error('down'));
    const log = vi.spyOn(Logger.prototype, 'error').mockReturnValue();
    await expect(replace()).resolves.toMatchObject({ username: 'ada' });
    expect(log).toHaveBeenCalledExactlyOnceWith(
      'The files of a discarded bundle could not be deleted',
    );
  });

  it('deletes the new files after a known refusal', async () => {
    projects.replaceBundle.mockRejectedValue(
      new StorageLimitReachedException(),
    );
    await expect(replace()).rejects.toThrow(StorageLimitReachedException);
    expect(keys()).toEqual([`${OLD}/index.html`]);
  });

  it('keeps the new files when the outcome is unknown', async () => {
    projects.replaceBundle.mockRejectedValue(new Error('connection lost'));
    const log = vi.spyOn(Logger.prototype, 'error').mockReturnValue();
    await expect(replace()).rejects.toThrow('connection lost');
    expect(keys()).toHaveLength(2);
    expect(log).toHaveBeenCalledExactlyOnceWith(
      'An upload could not be confirmed, its files are left to the cleanup: Error',
    );
  });

  function clientLeavingDuringAnUpload(body: Buffer) {
    const request = fakeUpload(body);
    const upload = storage.uploadFile.bind(storage);
    vi.spyOn(storage, 'uploadFile').mockImplementation(async (...file) => {
      await upload(...file);
      Object.assign(request.socket, { destroyed: true });
    });
    return service.replace(1, PUBLIC_ID, request);
  }

  it.each([
    ['stops writing files once the client left', ['a.js', 'b.js']],
    ['does not save the files of a client that left during the last one', []],
  ])('%s', async (_, more) => {
    const site = fileForm(
      buildZip(
        ['index.html', ...more].map((name) => ({ name, content: 'new' })),
      ),
    );
    await expect(clientLeavingDuringAnUpload(site)).rejects.toMatchObject({
      status: 400,
      message: 'Incomplete upload',
    });
    expect(storage.sources).toHaveLength(1);
    expect(projects.replaceBundle).not.toHaveBeenCalled();
    expect(keys()).toEqual([`${OLD}/index.html`]);
  });

  it('takes one upload at a time and frees the place afterwards', async () => {
    const gate = Promise.withResolvers<void>();
    projects.replaceBundle.mockImplementationOnce(async () => {
      await gate.promise;
      throw new StorageLimitReachedException();
    });
    const first = replace();
    await expect(replace()).rejects.toThrow(UploadInProgressException);
    gate.resolve();
    await expect(first).rejects.toThrow(StorageLimitReachedException);
    await expect(replace(Buffer.from('broken'))).rejects.toThrow(
      'Invalid upload',
    );
    await expect(replace()).resolves.toBeDefined();
  });

  describe('from a repository', () => {
    const fromRepository = (request = fakeUpload(Buffer.alloc(0))) =>
      service.replaceFromRepository(1, PUBLIC_ID, request, {
        repositoryId: 11,
        folder: '',
      });

    it('stops the download and frees the place when the client leaves', async () => {
      const request = fakeUpload(Buffer.alloc(0));
      imports.downloadRepository.mockImplementationOnce(
        (_user, _repository, _path, _maxBytes, signal: AbortSignal) =>
          new Promise((_resolve, reject) => {
            signal.addEventListener('abort', () =>
              reject(signal.reason as Error),
            );
          }),
      );
      const left = expect(fromRepository(request)).rejects.toMatchObject({
        status: 400,
      });
      await vi.waitFor(() =>
        expect(imports.downloadRepository).toHaveBeenCalled(),
      );
      await expect(fromRepository()).rejects.toThrow(UploadInProgressException);
      request.socket.emit('close');
      await left;
      expect(request.socket.listenerCount('close')).toBe(0);
      imports.downloadRepository.mockRejectedValue(
        new ArchiveTooLargeException(),
      );
      await expect(fromRepository()).rejects.toMatchObject({ status: 413 });
      expect(keys()).toEqual([`${OLD}/index.html`]);
    });

    it('downloads nothing when the storage is full', async () => {
      projects.findAll.mockResolvedValue([
        PROJECT,
        { ...PROJECT, publicId: 'other', bundleBytes: '1000' },
      ]);
      await expect(fromRepository()).rejects.toThrow(
        StorageLimitReachedException,
      );
      expect(imports.downloadRepository).not.toHaveBeenCalled();
    });

    it('keeps the old version and no archive when the download fails', async () => {
      let target = '';
      imports.downloadRepository.mockImplementation(
        async (_user, _repository, path: string) => {
          target = path;
          await writeFile(path, 'partial');
          throw new ArchiveTooLargeException();
        },
      );
      await expect(fromRepository()).rejects.toMatchObject({ status: 413 });
      await expect(stat(dirname(target))).rejects.toThrow('ENOENT');
      expect(projects.replaceBundle).not.toHaveBeenCalled();
      expect(keys()).toEqual([`${OLD}/index.html`]);
    });
  });
});
