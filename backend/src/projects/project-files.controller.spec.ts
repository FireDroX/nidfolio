import type { Request, Response } from 'express';
import { PassThrough } from 'node:stream';
import { MemoryStorage } from '../../test/support/memory-storage.js';
import { ProjectNotFoundException } from '../common/exceptions/projects/project-not-found.exception.js';
import { StorageObjectNotFoundException } from '../common/exceptions/storage/storage-object-not-found.exception.js';
import type { Origins } from '../origins/origins.interface.js';
import type { PreviewsService } from '../previews/services/previews.service.js';
import { StoredFileResponder } from '../storage/services/stored-file.responder.js';
import { ProjectFilesController } from './project-files.controller.js';
import { writeProjectHeaders } from './project-security.js';
import type { ProjectShimService } from './services/project-shim.service.js';
import type { ProjectsService } from './services/projects.service.js';

const ORIGINS = {
  app: new URL('http://app.localhost'),
  site: new URL('http://site.localhost'),
  projects: new URL('http://projects.localhost:3000'),
} as Origins;

const ORIGIN = 'http://public.projects.localhost:3000';
const PAGE = 'http://site.localhost/ada/projects/game';
const rewrite = vi.fn((address: string | null) => ({
  version: address ?? 'private',
  create: () => new PassThrough(),
}));
const shim = { rewrite } as unknown as ProjectShimService;

describe('ProjectFilesController', () => {
  const findProject = vi.fn();
  const getPublishedFileKey = vi.fn();
  const getPreviewFileKey = vi.fn();
  const getPublishedPage = vi.fn();
  const send = vi.fn();
  const set = vi.fn();
  const redirect = vi.fn();
  const end = vi.fn();
  const status = vi.fn();
  const controller = new ProjectFilesController(
    ORIGINS,
    {
      getPublishedFileKey,
      getPreviewFileKey,
      getPublishedPage,
    } as unknown as ProjectsService,
    { send } as unknown as StoredFileResponder,
    { findProject } as unknown as PreviewsService,
    shim,
  );
  const response = { set, redirect, status, end } as unknown as Response;

  function request(destination?: string): Request {
    return {
      headers: destination ? { 'sec-fetch-dest': destination } : {},
    } as unknown as Request;
  }

  function serve(destination?: string, segments = ['a.js']) {
    return controller.file('public', segments, request(destination), response);
  }

  beforeEach(() => {
    vi.resetAllMocks();
    set.mockReturnValue(response);
    status.mockReturnValue(response);
    findProject.mockResolvedValue(null);
    getPublishedFileKey.mockResolvedValue('b/a.js');
    getPublishedPage.mockResolvedValue({ username: 'ada', slug: 'game' });
    rewrite.mockImplementation((address) => ({
      version: address ?? 'private',
      create: () => new PassThrough(),
    }));
  });

  it('serves a published project locked down', async () => {
    await serve();
    expect(getPublishedFileKey).toHaveBeenCalledWith('public', ['a.js']);
    expect(set.mock.calls).toEqual([
      ['Vary', 'Sec-Fetch-Dest'],
      [
        writeProjectHeaders({
          origin: ORIGIN,
          ancestors: 'http://site.localhost',
          preview: false,
          fetchMetadata: false,
        }),
      ],
    ]);
    expect(send).toHaveBeenCalledWith(
      expect.anything(),
      response,
      'b/a.js',
      'no-cache',
      undefined,
    );
    expect(getPublishedPage).not.toHaveBeenCalled();
  });

  it('lets the application frame a temporary project, uncached', async () => {
    findProject.mockResolvedValue({ portfolioId: 3, publicId: 'real' });
    getPreviewFileKey.mockResolvedValue('b/index.html');
    await controller.file('public', undefined, request('iframe'), response);
    expect(getPreviewFileKey).toHaveBeenCalledWith(3, 'real', []);
    expect(getPublishedFileKey).not.toHaveBeenCalled();
    expect(getPublishedPage).not.toHaveBeenCalled();
    expect(set).toHaveBeenCalledWith(
      writeProjectHeaders({
        origin: ORIGIN,
        ancestors: 'http://site.localhost http://app.localhost',
        preview: true,
        fetchMetadata: true,
      }),
    );
    expect(rewrite).toHaveBeenCalledWith(null);
    expect(send).toHaveBeenCalledWith(
      expect.anything(),
      response,
      'b/index.html',
      'no-store',
      expect.objectContaining({ version: 'private' }),
    );
  });

  it.each([
    ['a published project', null, 'iframe', '(response-origin)'],
    ['a published project', null, 'script', '(response-origin)'],
    ['a published project', null, undefined, undefined],
    [
      'a preview',
      { portfolioId: 3, publicId: 'real' },
      'iframe',
      '(response-origin)',
    ],
    ['a preview', { portfolioId: 3, publicId: 'real' }, undefined, undefined],
  ])(
    'sends the connection allowlist of %s only with Sec-Fetch-Dest (%#)',
    async (_name, preview, destination, allowlist) => {
      findProject.mockResolvedValue(preview);
      getPreviewFileKey.mockResolvedValue('b/a.js');
      await serve(destination);
      expect(set.mock.calls[0]).toEqual(['Vary', 'Sec-Fetch-Dest']);
      const sent = set.mock.calls[1][0] as Record<string, string>;
      expect(sent['Content-Security-Policy']).toContain('sandbox');
      expect(sent['Connection-Allowlist']).toBe(allowlist);
    },
  );

  it.each([undefined, 'iframe', 'frame'])(
    'prepares a page asked for by %s',
    async (destination) => {
      getPublishedFileKey.mockResolvedValue('b/index.html');
      await serve(destination);
      expect(rewrite).toHaveBeenCalledWith(PAGE);
      expect(send).toHaveBeenCalledWith(
        expect.anything(),
        response,
        'b/index.html',
        'no-cache',
        expect.objectContaining({ version: PAGE }),
      );
    },
  );

  it.each([
    ['empty', 'b/index.html'],
    ['object', 'b/index.html'],
    ['iframe', 'b/icon.svg'],
    ['script', 'b/a.js'],
  ])('leaves what is asked for by %s untouched: %s', async (dest, key) => {
    getPublishedFileKey.mockResolvedValue(key);
    await serve(dest);
    expect(rewrite).not.toHaveBeenCalled();
    expect(send.mock.calls[0][4]).toBeUndefined();
  });

  it('sends a direct visit to the portfolio page of the project', async () => {
    await serve('document');
    expect(set.mock.calls).toEqual([
      ['Vary', 'Sec-Fetch-Dest'],
      ['Cache-Control', 'no-store'],
    ]);
    expect(redirect).toHaveBeenCalledWith(302, PAGE);
    expect(send).not.toHaveBeenCalled();
  });

  it('hides a temporary address opened directly', async () => {
    findProject.mockResolvedValue({ portfolioId: 3, publicId: 'real' });
    getPreviewFileKey.mockResolvedValue('b/index.html');
    await expect(serve('document')).rejects.toThrow(ProjectNotFoundException);
    expect(redirect).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('does not redirect a project that cannot be found', async () => {
    getPublishedFileKey.mockRejectedValue(new ProjectNotFoundException());
    await expect(serve('document')).rejects.toThrow(ProjectNotFoundException);
    expect(redirect).not.toHaveBeenCalled();
  });

  it('answers a preflight without looking anything up', () => {
    controller.preflight(response);
    expect(set).toHaveBeenCalledWith({
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Max-Age': '600',
      Vary: 'Sec-Fetch-Dest',
    });
    expect(status).toHaveBeenCalledWith(204);
    expect(end).toHaveBeenCalled();
    expect(findProject).not.toHaveBeenCalled();
    expect(getPublishedFileKey).not.toHaveBeenCalled();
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
      shim,
    );
    await controller.file(
      'public',
      undefined,
      { method: 'GET', headers: { 'sec-fetch-dest': 'empty' } } as Request,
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
