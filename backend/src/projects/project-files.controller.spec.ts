import type { Request, Response } from 'express';
import type { Origins } from '../origins/origins.interface.js';
import type { PreviewsService } from '../previews/services/previews.service.js';
import type { StoredFileResponder } from '../storage/services/stored-file.responder.js';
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
