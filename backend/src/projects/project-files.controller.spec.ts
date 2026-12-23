import type { Request, Response } from 'express';
import { PassThrough } from 'node:stream';
import { MemoryStorage } from '../../test/support/memory-storage.js';
import { StorageObjectNotFoundException } from '../common/exceptions/storage/storage-object-not-found.exception.js';
import type { Origins } from '../origins/origins.interface.js';
import type { PreviewsService } from '../previews/services/previews.service.js';
import { StoredFileResponder } from '../storage/services/stored-file.responder.js';
import { ProjectFilesController } from './project-files.controller.js';
import type { ProjectsService } from './services/projects.service.js';

const ORIGINS = {
  app: new URL('http://app.localhost'),
  site: new URL('http://site.localhost'),
} as Origins;

describe('ProjectFilesController', () => {
  const findProject = vi.fn();
  const getPublishedFileKey = vi.fn();
  const getPreviewFileKey = vi.fn();
  const send = vi.fn();
  const set = vi.fn();
  const controller = new ProjectFilesController(
    ORIGINS,
    {
      getPublishedFileKey,
      getPreviewFileKey,
    } as unknown as ProjectsService,
    { send } as unknown as StoredFileResponder,
    { findProject } as unknown as PreviewsService,
  );
  const request = {} as Request;
  const response = { set } as unknown as Response;

  beforeEach(() => vi.resetAllMocks());

  it('serves a published project with its usual headers', async () => {
    findProject.mockResolvedValue(null);
    getPublishedFileKey.mockResolvedValue('key');
    await controller.file('public', ['a.js'], request, response);
    expect(getPublishedFileKey).toHaveBeenCalledWith('public', ['a.js']);
    expect(set.mock.calls).toEqual([
      [
        {
          'Content-Security-Policy': 'frame-ancestors http://site.localhost',
          'Origin-Agent-Cluster': '?1',
          'Referrer-Policy': 'no-referrer',
          'X-Content-Type-Options': 'nosniff',
        },
      ],
    ]);
    expect(send).toHaveBeenCalledWith(request, response, 'key', 'no-cache');
  });

  it('lets the application frame a temporary project, uncached', async () => {
    findProject.mockResolvedValue({ portfolioId: 3, publicId: 'real' });
    getPreviewFileKey.mockResolvedValue('key');
    await controller.file('temporary', undefined, request, response);
    expect(getPreviewFileKey).toHaveBeenCalledWith(3, 'real', []);
    expect(getPublishedFileKey).not.toHaveBeenCalled();
    expect(set).toHaveBeenCalledWith({
      'Content-Security-Policy':
        'frame-ancestors http://site.localhost http://app.localhost',
      'Origin-Agent-Cluster': '?1',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
    });
    expect(send).toHaveBeenCalledWith(request, response, 'key', 'no-store');
  });
});

describe('ProjectFilesController during a replacement', () => {
  const getPublishedFileKey = vi.fn();
  const getPreviewFileKey = vi.fn();
  const findProject = vi.fn();
  let storage: MemoryStorage;
  let headers: Record<string, string>;
  let received: Buffer[];

  async function serve(): Promise<void> {
    const response = Object.assign(new PassThrough(), {
      headersSent: false,
      set: (values: Record<string, string> | string, value?: string) => {
        Object.assign(
          headers,
          typeof values === 'string' ? { [values]: value } : values,
        );
        return response;
      },
    });
    response.on('data', (chunk: Buffer) => received.push(chunk));
    const controller = new ProjectFilesController(
      ORIGINS,
      {
        getPublishedFileKey,
        getPreviewFileKey,
      } as unknown as ProjectsService,
      new StoredFileResponder(storage),
      { findProject } as unknown as PreviewsService,
    );
    await controller.file(
      'public',
      undefined,
      { method: 'GET' } as Request,
      response as unknown as Response,
    );
  }

  async function swap(): Promise<void> {
    await storage.upload('new/index.html', Buffer.from('new!'), 'text/html');
    storage.objects.delete('old/index.html');
  }

  beforeEach(async () => {
    vi.resetAllMocks();
    headers = {};
    received = [];
    storage = new MemoryStorage();
    await storage.upload('old/index.html', Buffer.from('old'), 'text/html');
  });

  afterEach(() => vi.restoreAllMocks());

  describe.each(['stat', 'openStream'] as const)('before %s', (method) => {
    function swapBefore() {
      const original = storage[method].bind(storage) as (
        key: string,
      ) => Promise<never>;
      vi.spyOn(storage, method).mockImplementationOnce(async (key: string) => {
        await swap();
        return original(key);
      });
    }

    it.each([
      ['a visitor', null, getPublishedFileKey],
      ['a preview', { portfolioId: 1, publicId: 'real' }, getPreviewFileKey],
    ])('serves the new version to %s', async (_, preview, findKey) => {
      findProject.mockResolvedValue(preview);
      findKey
        .mockResolvedValueOnce('old/index.html')
        .mockResolvedValueOnce('new/index.html');
      swapBefore();
      await serve();
      expect(Buffer.concat(received).toString()).toBe('new!');
      expect(headers['ETag']).toBe('"new/index.html"');
      expect(headers['Content-Length']).toBe('4');
      expect(headers['X-Content-Type-Options']).toBe('nosniff');
    });
  });

  it('gives up when the key has not changed', async () => {
    findProject.mockResolvedValue(null);
    getPublishedFileKey.mockResolvedValue('gone/index.html');
    await expect(serve()).rejects.toThrow(StorageObjectNotFoundException);
    expect(getPublishedFileKey).toHaveBeenCalledTimes(2);
  });
});
