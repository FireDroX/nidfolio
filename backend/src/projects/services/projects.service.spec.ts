import type { ProjectRepository } from '../persistence/project.repository.js';
import { createPublicId } from '../public-id.js';
import { ProjectsService } from './projects.service.js';

const PUBLIC_ID = 'abcdefgh12345678';

describe('ProjectsService', () => {
  const findPublishedByPublicId = vi.fn();
  const findOne = vi.fn();
  const service = new ProjectsService({
    findPublishedByPublicId,
    findOne,
  } as Partial<ProjectRepository> as ProjectRepository);

  beforeEach(() => {
    findPublishedByPublicId.mockReset();
    findPublishedByPublicId.mockResolvedValue({
      bundleKey: 'bundle',
    });
  });

  it.each([
    [[], 'bundle/index.html'],
    [[''], 'bundle/index.html'],
    [['game.js'], 'bundle/game.js'],
    [['levels', '1.json'], 'bundle/levels/1.json'],
    [['docs', ''], 'bundle/docs/index.html'],
  ])('finds the file of %j', async (segments, key) => {
    await expect(
      service.getPublishedFileKey(PUBLIC_ID, segments),
    ).resolves.toBe(key);
  });

  it.each([
    [['..', 'other', 'index.html']],
    [['a', '..', '..', 'index.html']],
    [['../other']],
    [['..\\other']],
    [['.env']],
    [['a', '', 'b']],
    [['a\0.js']],
  ])('refuses %j', async (segments) => {
    await expect(
      service.getPublishedFileKey(PUBLIC_ID, segments),
    ).rejects.toThrow('Project not found');
  });

  it('refuses a project without files', async () => {
    findPublishedByPublicId.mockResolvedValue({ bundleKey: null });
    await expect(service.getPublishedFileKey(PUBLIC_ID, [])).rejects.toThrow(
      'Project not found',
    );
  });

  it('does not query the database for an invalid identifier', async () => {
    await expect(service.getPublishedByPublicId('../x')).rejects.toThrow();
    expect(findPublishedByPublicId).not.toHaveBeenCalled();
  });

  it('finds a file of a published project of the previewed portfolio', async () => {
    findOne.mockResolvedValue({ published: true, bundleKey: 'draft' });
    await expect(
      service.getPreviewFileKey(3, PUBLIC_ID, ['game.js']),
    ).resolves.toBe('draft/game.js');
    expect(findOne).toHaveBeenCalledWith(3, PUBLIC_ID);
  });

  it.each([
    ['unknown', null],
    ['hidden', { published: false, bundleKey: 'draft' }],
    ['without files', { published: true, bundleKey: null }],
  ])('refuses in a preview a project that is %s', async (_case, project) => {
    findOne.mockResolvedValue(project);
    await expect(service.getPreviewFileKey(3, PUBLIC_ID, [])).rejects.toThrow(
      'Project not found',
    );
  });

  it('creates identifiers the database accepts', () => {
    const ids = Array.from({ length: 50 }, createPublicId);
    expect(new Set(ids).size).toBe(50);
    ids.forEach((id) => expect(id).toMatch(/^[a-z0-9]{16}$/));
  });
});
