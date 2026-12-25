import type { Request } from 'express';
import { ProjectImageNotFoundException } from '../../common/exceptions/projects/project-image-not-found.exception.js';
import { ProjectNotFoundException } from '../../common/exceptions/projects/project-not-found.exception.js';
import { UploadInProgressException } from '../../common/exceptions/projects/upload-in-progress.exception.js';
import type { StoredImagesService } from '../../images/services/stored-images.service.js';
import type { PortfoliosService } from '../../portfolios/services/portfolios.service.js';
import type { ProjectRepository } from '../persistence/project.repository.js';
import type { OwnedProjectsService } from './owned-projects.service.js';
import { ProjectImagesService } from './project-images.service.js';

const PUBLIC_ID = 'abcdefgh12345678';
const KEY = `portfolios/3/projects/${PUBLIC_ID}/image-1.webp`;
const request = {} as Request;

describe('ProjectImagesService', () => {
  const portfolios = { getOwn: vi.fn() };
  const projects = { get: vi.fn() };
  const repository = { updateImage: vi.fn() };
  const images = { replace: vi.fn(), remove: vi.fn() };
  let service: ProjectImagesService;

  beforeEach(() => {
    vi.resetAllMocks();
    portfolios.getOwn.mockResolvedValue({ id: 3 });
    projects.get.mockResolvedValue({
      portfolioId: 3,
      publicId: PUBLIC_ID,
      imageKey: KEY,
    });
    images.replace.mockResolvedValue(KEY);
    service = new ProjectImagesService(
      portfolios as unknown as PortfoliosService,
      projects as unknown as OwnedProjectsService,
      repository as unknown as ProjectRepository,
      images as unknown as StoredImagesService,
    );
  });

  it("gives the key of the image of the account's project", async () => {
    await expect(service.getKey(7, PUBLIC_ID)).resolves.toBe(KEY);
    expect(portfolios.getOwn).toHaveBeenCalledWith(7);
    expect(projects.get).toHaveBeenCalledWith(3, PUBLIC_ID);
  });

  it('reports a project without image', async () => {
    projects.get.mockResolvedValue({ imageKey: null });

    await expect(service.getKey(7, PUBLIC_ID)).rejects.toThrow(
      ProjectImageNotFoundException,
    );
  });

  it('receives nothing for a project the account does not have', async () => {
    projects.get.mockRejectedValue(new ProjectNotFoundException());

    for (const work of [
      () => service.getKey(7, PUBLIC_ID),
      () => service.replace(7, PUBLIC_ID, request),
      () => service.remove(7, PUBLIC_ID),
    ]) {
      await expect(work()).rejects.toThrow(ProjectNotFoundException);
    }

    expect(images.replace).not.toHaveBeenCalled();
    expect(images.remove).not.toHaveBeenCalled();
  });

  it('saves the whole image, 1600 pixels at most, in the project folder', async () => {
    await expect(service.replace(7, PUBLIC_ID, request)).resolves.toBe(KEY);

    expect(images.replace).toHaveBeenCalledWith(
      request,
      { width: 1600, height: 1600, fit: 'inside' },
      `portfolios/3/projects/${PUBLIC_ID}/image`,
      expect.any(Function),
    );
  });

  it('switches the image of that project alone', async () => {
    images.remove.mockImplementation((slot: (change: unknown) => unknown) =>
      slot('change'),
    );

    await service.remove(7, PUBLIC_ID);

    expect(repository.updateImage).toHaveBeenCalledWith(3, PUBLIC_ID, 'change');
  });

  it('works on one image at a time per account, then lets go', async () => {
    const upload = Promise.withResolvers<string>();
    images.replace.mockReturnValueOnce(upload.promise);
    const first = service.replace(7, PUBLIC_ID, request);

    await expect(service.replace(7, PUBLIC_ID, request)).rejects.toThrow(
      UploadInProgressException,
    );
    await expect(service.remove(7, PUBLIC_ID)).rejects.toThrow(
      UploadInProgressException,
    );
    await service.remove(8, PUBLIC_ID);
    upload.resolve(KEY);
    await first;
    await service.remove(7, PUBLIC_ID);
  });
});
