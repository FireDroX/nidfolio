import type {
  GithubRepositoriesClient,
  GithubRepositoryDetails,
} from '../../auth/services/github-repositories-client.service.js';
import { GithubTimeoutException } from '../../common/exceptions/projects/github-timeout.exception.js';
import { ProjectLimitReachedException } from '../../common/exceptions/projects/project-limit-reached.exception.js';
import { RepositoryAlreadyImportedException } from '../../common/exceptions/projects/repository-already-imported.exception.js';
import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import type { UsersService } from '../../users/services/users.service.js';
import type { ProjectRepository } from '../persistence/project.repository.js';
import { GithubImportsService } from './github-imports.service.js';

const PORTFOLIO = { id: 3, defaultLocale: 'fr' } as Portfolio;

function repository(id: number): GithubRepositoryDetails {
  return {
    id,
    name: `repo-${id}`,
    description: null,
    language: null,
    url: `https://github.com/ada/repo-${id}`,
    homepage: null,
    fork: false,
    pushedAt: null,
    languages: [],
  };
}

describe('GithubImportsService', () => {
  const github = {
    listPublicRepositories: vi.fn(),
    findPublicRepository: vi.fn(),
    downloadArchive: vi.fn(),
  };
  const users = { findOauthAccounts: vi.fn() };
  const projects = { findAll: vi.fn(), createFromGithub: vi.fn() };
  let service: GithubImportsService;

  function linkedTo(providerUserId: string) {
    users.findOauthAccounts.mockResolvedValue([
      { provider: 'github', providerUserId },
    ]);
  }

  const list = () => service.list(1, PORTFOLIO.id);
  const importing = (...ids: number[]) => service.import(1, PORTFOLIO, ids);
  const tried = () =>
    github.findPublicRepository.mock.calls.map(([, id]) => id as number);

  beforeEach(() => {
    vi.resetAllMocks();
    service = new GithubImportsService(
      github as unknown as GithubRepositoriesClient,
      users as unknown as UsersService,
      projects as unknown as ProjectRepository,
    );
    linkedTo('7');
    projects.findAll.mockResolvedValue([]);
    projects.createFromGithub.mockImplementation(
      (_portfolioId, project: object) => Promise.resolve(project),
    );
    github.listPublicRepositories.mockResolvedValue({
      repositories: [repository(11), repository(12)],
      truncated: true,
    });
    github.findPublicRepository.mockImplementation((_account, id: number) =>
      Promise.resolve(repository(id)),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('refuses an account without GitHub', async () => {
    users.findOauthAccounts.mockResolvedValue([]);
    for (const call of [list(), importing(11)]) {
      await expect(call).rejects.toThrow('No GitHub account linked');
    }
    expect(github.listPublicRepositories).not.toHaveBeenCalled();
    expect(github.findPublicRepository).not.toHaveBeenCalled();
  });

  it('passes on that the client gave the download up', async () => {
    const client = new AbortController();
    github.downloadArchive.mockImplementation(
      (_account, _id, _target, _maxBytes, signal: AbortSignal) => {
        expect(signal.aborted).toBe(false);
        client.abort('left');
        expect(signal.reason).toBe('left');
        return Promise.resolve(repository(11));
      },
    );
    await expect(
      service.downloadRepository(1, 11, 'a.zip', 100, client.signal),
    ).resolves.toBe('https://github.com/ada/repo-11');
  });

  it('marks what is imported at every request, from the same list', async () => {
    await expect(list()).resolves.toMatchObject({
      repositories: [
        { id: 11, imported: false },
        { id: 12, imported: false },
      ],
      truncated: true,
    });
    projects.findAll.mockResolvedValue([
      { githubRepoId: '12' },
      { githubRepoId: null },
    ]);
    await expect(list()).resolves.toMatchObject({
      repositories: [{ imported: false }, { imported: true }],
    });
    expect(github.listPublicRepositories).toHaveBeenCalledExactlyOnceWith('7');
  });

  it('shares one call between simultaneous requests', async () => {
    await Promise.all([list(), list(), list()]);
    expect(github.listPublicRepositories).toHaveBeenCalledOnce();
  });

  it('keeps a list for five minutes', async () => {
    vi.useFakeTimers();
    await list();
    vi.advanceTimersByTime(5 * 60_000 - 1);
    await list();
    expect(github.listPublicRepositories).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(1);
    await list();
    expect(github.listPublicRepositories).toHaveBeenCalledTimes(2);
  });

  it('never keeps a failure', async () => {
    github.listPublicRepositories.mockRejectedValueOnce(
      new GithubTimeoutException(),
    );
    await expect(list()).rejects.toThrow(GithubTimeoutException);
    await expect(list()).resolves.toMatchObject({ truncated: true });
    await list();
    expect(github.listPublicRepositories).toHaveBeenCalledTimes(2);
  });

  it('forgets the oldest list beyond 200 accounts', async () => {
    for (let id = 1; id <= 201; id += 1) {
      linkedTo(String(id));
      await list();
    }
    linkedTo('2');
    await list();
    expect(github.listPublicRepositories).toHaveBeenCalledTimes(201);
    linkedTo('1');
    await list();
    expect(github.listPublicRepositories).toHaveBeenCalledTimes(202);
  });

  it('reads each repository again, under one deadline', async () => {
    await list();
    const results = await importing(11, 12);
    expect(results).toMatchObject([
      { id: 11, project: { name: 'repo-11', source: 'github' } },
      { id: 12, project: { name: 'repo-12' } },
    ]);
    expect(projects.createFromGithub).toHaveBeenLastCalledWith(
      3,
      expect.objectContaining({ slug: 'repo-12' }),
      '12',
    );
    const [first, second] = github.findPublicRepository.mock.calls;
    expect(first[0]).toBe('7');
    expect(first[2]).toBeInstanceOf(AbortSignal);
    expect(second[2]).toBe(first[2]);
  });

  it('goes on after a refused repository', async () => {
    github.findPublicRepository.mockResolvedValueOnce(null);
    projects.createFromGithub.mockRejectedValueOnce(
      new RepositoryAlreadyImportedException(),
    );
    const results = await importing(11, 12, 13);
    expect(results).toMatchObject([
      { id: 11, error: { message: 'Repository not found' } },
      { id: 12, error: { message: 'Repository already imported' } },
      { id: 13, project: { name: 'repo-13' } },
    ]);
  });

  it.each([
    ['GitHub fails', new GithubTimeoutException()],
    ['the plan is full', new ProjectLimitReachedException()],
  ])('stops as soon as %s', async (_, error) => {
    projects.createFromGithub
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(error);
    const results = await importing(11, 12, 13, 14);
    expect(results.slice(1)).toEqual([
      { id: 12, error },
      { id: 13, error },
      { id: 14, error },
    ]);
    expect(tried()).toEqual([11, 12]);
  });

  it('does not make a result of an unexpected error', async () => {
    projects.createFromGithub.mockRejectedValueOnce(new Error('boom'));
    await expect(importing(11, 12)).rejects.toThrow('boom');
    expect(tried()).toEqual([11]);
  });
});
