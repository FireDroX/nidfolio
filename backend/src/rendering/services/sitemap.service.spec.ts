import { Logger } from '@nestjs/common';
import { gunzipSync } from 'node:zlib';
import type { Origins } from '../../origins/origins.interface.js';
import type { ListedPortfolio } from '../../portfolios/persistence/portfolio.repository.js';
import type { PortfoliosService } from '../../portfolios/services/portfolios.service.js';
import type { ProjectsService } from '../../projects/services/projects.service.js';
import { SITEMAP_LIFETIME_MS } from '../rendering.constants.js';
import { SitemapService } from './sitemap.service.js';

const ORIGINS = { site: new URL('https://example.org') } as Origins;
const HOUR = 60 * 60 * 1000;

function portfolio(
  id: number,
  changes: Partial<ListedPortfolio> = {},
): ListedPortfolio {
  return {
    id,
    username: `student-${id}`,
    headline: { fr: 'Bonjour' },
    defaultLocale: 'fr',
    config: { version: 1 },
    ...changes,
  };
}

function read(files: Buffer[]): string[][] {
  return files.map((file) =>
    [
      ...gunzipSync(file)
        .toString()
        .matchAll(/<loc>([^<]*)<\/loc>/g),
    ].map(([, address]) => address),
  );
}

describe('SitemapService', () => {
  let stored: ListedPortfolio[];
  let slugs: { portfolioId: number; slug: string }[];
  let now: number;
  let service: SitemapService;
  const findPublishedAfter = vi.fn();
  const findPublishedSlugs = vi.fn();

  beforeEach(() => {
    stored = [portfolio(1)];
    slugs = [];
    now = 1_000_000;
    vi.resetAllMocks();
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    findPublishedAfter.mockImplementation((afterId: number, limit: number) =>
      Promise.resolve(stored.filter(({ id }) => id > afterId).slice(0, limit)),
    );
    findPublishedSlugs.mockImplementation((ids: number[]) =>
      Promise.resolve(
        slugs.filter(({ portfolioId }) => ids.includes(portfolioId)),
      ),
    );
    service = new SitemapService(
      ORIGINS,
      { findPublishedAfter } as unknown as PortfoliosService,
      { findPublishedSlugs } as unknown as ProjectsService,
    );
  });

  afterEach(() => vi.restoreAllMocks());

  it('reads the portfolios by batches, from the last identifier', async () => {
    stored = Array.from({ length: 450 }, (_, index) =>
      portfolio(index * 2 + 1),
    );
    const [file] = read(await service.getFiles());
    expect(file).toHaveLength(450 * 4);
    expect(findPublishedAfter.mock.calls).toEqual([
      [0, 200],
      [399, 200],
      [799, 200],
    ]);
    expect(
      findPublishedSlugs.mock.calls.map(([ids]) => (ids as number[]).length),
    ).toEqual([200, 200, 50]);
  });

  it('gives each portfolio its own projects', async () => {
    stored = [portfolio(1), portfolio(2)];
    slugs = [{ portfolioId: 2, slug: 'game' }];
    const [file] = read(await service.getFiles());
    expect(file.filter((address) => address.endsWith('/game'))).toEqual([
      'https://example.org/student-2/projects/game',
    ]);
  });

  it('closes a file at 10 000 addresses, even inside a portfolio', async () => {
    slugs = Array.from({ length: 10_001 }, (_, index) => ({
      portfolioId: 1,
      slug: `project-${index}`,
    }));
    const files = read(await service.getFiles());
    expect(files.map((file) => file.length)).toEqual([10_000, 5]);
    expect(files[1][0]).toBe(
      'https://example.org/student-1/projects/project-9996',
    );
  });

  it('adds no empty file after a full one', async () => {
    slugs = Array.from({ length: 9_996 }, (_, index) => ({
      portfolioId: 1,
      slug: `project-${index}`,
    }));
    expect(read(await service.getFiles()).map((file) => file.length)).toEqual([
      10_000,
    ]);
  });

  it('writes one empty file without any portfolio', async () => {
    stored = [];
    expect(read(await service.getFiles())).toEqual([[]]);
  });

  it('runs one generation for simultaneous requests', async () => {
    const [first, second] = await Promise.all([
      service.getFiles(),
      service.getFiles(),
    ]);
    expect(second).toBe(first);
    expect(findPublishedAfter).toHaveBeenCalledTimes(1);
  });

  it('keeps a generation less than one hour from its start', async () => {
    expect(SITEMAP_LIFETIME_MS).toBe(HOUR);
    const start = now;
    findPublishedAfter.mockImplementationOnce(() => {
      now += 60_000;
      return Promise.resolve([portfolio(1)]);
    });
    const first = await service.getFiles();
    stored = [];

    now = start + HOUR - 1;
    expect(await service.getFiles()).toBe(first);
    expect(findPublishedAfter).toHaveBeenCalledTimes(1);

    now = start + HOUR;
    expect(read(await service.getFiles())).toEqual([[]]);
    expect(findPublishedAfter).toHaveBeenCalledTimes(2);
  });

  it('never keeps a failed generation nor serves an expired one', async () => {
    await service.getFiles();
    now += HOUR;
    findPublishedAfter.mockRejectedValueOnce(new Error('database down'));
    await expect(service.getFiles()).rejects.toThrow('database down');
    expect(read(await service.getFiles())[0]).toHaveLength(4);
    expect(findPublishedAfter).toHaveBeenCalledTimes(3);
  });

  it('leaves out a refused username silently', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockReturnValue();
    stored = [portfolio(1, { username: 'admin' }), portfolio(2)];
    const [file] = read(await service.getFiles());
    expect(file).toHaveLength(4);
    expect(file[0]).toBe('https://example.org/student-2');
    expect(warn).not.toHaveBeenCalled();
  });

  it('leaves out unreadable settings with a warning', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockReturnValue();
    stored = [portfolio(1, { config: { version: 'secret' } }), portfolio(2)];
    const [file] = read(await service.getFiles());
    expect(file).toHaveLength(4);
    expect(file[0]).toBe('https://example.org/student-2');
    expect(warn.mock.calls).toEqual([
      [
        'Portfolio 1 is left out of the sitemap: InvalidPortfolioConfigException',
      ],
    ]);
  });
});
