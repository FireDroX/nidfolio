import { Logger } from '@nestjs/common';
import { StorageUnavailableException } from '../../common/exceptions/storage/storage-unavailable.exception.js';
import type { CreateProjectDto } from '../dto/create-project.dto.js';
import type { Project, ProjectSource } from '../entities/project.entity.js';
import type { ProjectRepository } from '../persistence/project.repository.js';
import { OwnedProjectsService } from './owned-projects.service.js';

const PUBLIC_ID = 'abcdefgh12345678';
const LINK: CreateProjectDto = {
  source: 'link',
  name: 'Orbite',
  demoUrl: 'https://example.com/orbite',
};

describe('OwnedProjectsService', () => {
  const projects = {
    findPublished: vi.fn(),
    findPublishedSlugs: vi.fn(),
    findPublishedByPublicId: vi.fn(),
    findPublishedPage: vi.fn(),
    findAll: vi.fn(),
    findOne: vi.fn(),
    create: vi.fn(),
    createFromGithub: vi.fn(),
    update: vi.fn(),
    reorder: vi.fn(),
    delete: vi.fn(),
    updateImage: vi.fn(),
    findPlan: vi.fn(),
    findPlanByCode: vi.fn(),
    createWithBundle: vi.fn(),
    replaceBundle: vi.fn(),
    removeBundle: vi.fn(),
  } satisfies ProjectRepository;
  const storage = {
    upload: vi.fn(),
    uploadFile: vi.fn(),
    stat: vi.fn(),
    openStream: vi.fn(),
    listKeys: vi.fn(),
    listObjects: vi.fn(),
    deleteMany: vi.fn(),
  };
  const service = new OwnedProjectsService(projects, storage);

  function updatingA(source: ProjectSource) {
    projects.update.mockImplementation(
      (
        _portfolioId,
        _publicId,
        _changes,
        assertAllowed: (current: Project) => void,
      ) => {
        assertAllowed({ source } as Project);
        return Promise.resolve();
      },
    );
  }

  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([5, 0, null])(
    'gives the %j project limit, the size limits and the space used',
    async (maxProjects) => {
      projects.findPlan.mockResolvedValue({
        code: 'free',
        maxProjects,
        maxBundleBytes: '50',
        maxStorageBytes: '100',
      });
      projects.findAll.mockResolvedValue([
        { bundleBytes: '30', published: true },
        { bundleBytes: '12', published: false },
      ]);
      await expect(service.getQuota(3, 7)).resolves.toStrictEqual({
        maxProjects,
        maxBundleBytes: 50,
        maxStorageBytes: 100,
        usedStorageBytes: 42,
      });
      expect(projects.findPlan).toHaveBeenCalledExactlyOnceWith(3);
      expect(projects.findAll).toHaveBeenCalledExactlyOnceWith(7);
    },
  );

  it('fills in what a new project does not say', async () => {
    await service.create(1, LINK);
    expect(projects.create).toHaveBeenCalledWith(1, {
      publicId: expect.stringMatching(/^[a-z0-9]{16}$/) as string,
      slug: 'orbite',
      source: 'link',
      name: 'Orbite',
      description: {},
      type: null,
      stack: [],
      contributors: [],
      repoUrl: null,
      demoUrl: 'https://example.com/orbite',
      published: true,
      featured: false,
    });
  });

  it('trims the texts and keeps an explicit slug', async () => {
    await service.create(1, {
      ...LINK,
      name: '  Orbite  ',
      slug: 'my-game',
      stack: [' React '],
      contributors: [' Ada '],
    });
    expect(projects.create).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        name: 'Orbite',
        slug: 'my-game',
        stack: ['React'],
        contributors: ['Ada'],
      }),
    );
  });

  it.each([
    'http://example.com',
    'javascript:alert(1)',
    'https://user@example.com',
    'https://user:secret@example.com',
    'https://:secret@example.com',
    'https://',
    'https://exa%mple.com',
  ])('refuses the address %j', async (address) => {
    for (const field of ['demoUrl', 'repoUrl']) {
      const refused = { response: { message: 'Invalid field', field } };
      await expect(
        service.create(1, { ...LINK, [field]: address }),
      ).rejects.toMatchObject(refused);
      await expect(
        service.update(1, PUBLIC_ID, { [field]: address }),
      ).rejects.toMatchObject(refused);
    }
    expect(projects.create).not.toHaveBeenCalled();
    expect(projects.update).not.toHaveBeenCalled();
  });

  it('only sends the fields that change', async () => {
    updatingA('link');
    await service.update(1, PUBLIC_ID, { name: ' New ', repoUrl: null });
    expect(projects.update.mock.calls[0][2]).toStrictEqual({
      name: 'New',
      repoUrl: null,
    });
  });

  it.each([
    ['link', 'demoUrl'],
    ['github', 'repoUrl'],
  ] as const)('keeps the address a %s project needs', async (source, field) => {
    updatingA(source);
    await expect(
      service.update(1, PUBLIC_ID, { [field]: null }),
    ).rejects.toMatchObject({ response: { field } });
  });

  it.each([
    ['static', 'demoUrl'],
    ['static', 'repoUrl'],
    ['link', 'repoUrl'],
    ['github', 'demoUrl'],
  ] as const)('lets a %s project clear %s', async (source, field) => {
    updatingA(source);
    await expect(
      service.update(1, PUBLIC_ID, { [field]: null }),
    ).resolves.toBeUndefined();
  });

  it('answers not found to a malformed identifier without a query', async () => {
    const notFound = 'Project not found';
    await expect(service.get(1, 'é')).rejects.toThrow(notFound);
    await expect(service.update(1, 'é', {})).rejects.toThrow(notFound);
    await expect(service.delete(1, '../x')).rejects.toThrow(notFound);
    expect(projects.findOne).not.toHaveBeenCalled();
    expect(projects.delete).not.toHaveBeenCalled();
    expect(storage.listKeys).not.toHaveBeenCalled();
  });

  it('deletes the row, then the files of its folder only', async () => {
    const calls: string[] = [];
    projects.delete.mockImplementation(() => {
      calls.push('row');
      return Promise.resolve();
    });
    storage.listKeys.mockImplementation((prefix: string) => {
      calls.push(prefix);
      return Promise.resolve(['a', 'b']);
    });
    await service.delete(7, PUBLIC_ID);
    expect(calls).toEqual(['row', `portfolios/7/projects/${PUBLIC_ID}/`]);
    expect(storage.deleteMany).toHaveBeenCalledWith(['a', 'b']);
  });

  it('keeps the files when the row is not deleted', async () => {
    projects.delete.mockRejectedValue(new Error('database down'));
    await expect(service.delete(7, PUBLIC_ID)).rejects.toThrow('database down');
    expect(storage.listKeys).not.toHaveBeenCalled();
  });

  it.each(['listKeys', 'deleteMany'] as const)(
    'logs a failure of %s and still succeeds',
    async (operation) => {
      const log = vi.spyOn(Logger.prototype, 'error').mockReturnValue();
      storage.listKeys.mockResolvedValue(['secret/key']);
      storage[operation].mockRejectedValue(new StorageUnavailableException());
      await expect(service.delete(7, PUBLIC_ID)).resolves.toBeUndefined();
      expect(log).toHaveBeenCalledExactlyOnceWith(
        `The files of the deleted project ${PUBLIC_ID} could not be removed`,
      );
    },
  );
});
