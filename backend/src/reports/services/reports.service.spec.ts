import { ReportNotFoundException } from '../../common/exceptions/reports/report-not-found.exception.js';
import type { Report } from '../entities/report.entity.js';
import { REPORT_PAGE_SIZE, ReportsService } from './reports.service.js';

describe('ReportsService', () => {
  const findPage = vi.fn();
  const findById = vi.fn();
  const resolveOpen = vi.fn();
  const countByTargets = vi.fn();
  const service = new ReportsService({
    findPage,
    findById,
    countByTargets,
    resolveOpen,
    deleteResolvedBefore: vi.fn(),
  });

  beforeEach(() => {
    vi.resetAllMocks();
    countByTargets.mockResolvedValue([]);
  });

  it('lists one page of a fixed size with the total', async () => {
    const report = { id: 4 } as Report;
    findPage.mockResolvedValue([[report], 21]);
    await expect(service.list({ status: 'open', page: 2 })).resolves.toEqual({
      items: [{ id: 4, targetReports: null }],
      total: 21,
      page: 2,
      pageSize: REPORT_PAGE_SIZE,
    });
    expect(findPage).toHaveBeenCalledWith({
      status: 'open',
      page: 2,
      pageSize: 20,
    });
  });

  it('resolves an open report and reads it back', async () => {
    const report = { id: 4, status: 'actioned' } as Report;
    findById.mockResolvedValue(report);
    await expect(service.resolve(4, 'actioned')).resolves.toMatchObject(report);
    expect(resolveOpen).toHaveBeenCalledWith(4, 'actioned', expect.any(Date));
  });

  it('returns a resolved report as it was', async () => {
    const report = { id: 4, status: 'dismissed' } as Report;
    findById.mockResolvedValue(report);
    await expect(service.resolve(4, 'actioned')).resolves.toMatchObject(report);
  });

  it('counts the reports of each target with one query for the page', async () => {
    const whole = { portfolioId: 1, projectId: null, projectSlug: null };
    const game = { portfolioId: 1, projectId: 7, projectSlug: 'game' };
    const other = { portfolioId: 2, projectId: null, projectSlug: null };
    findPage.mockResolvedValue([[whole, game, other, game], 4]);
    countByTargets.mockResolvedValue([
      { portfolioId: 1, projectId: null, total: 2 },
      { portfolioId: 1, projectId: 7, total: 3 },
      { portfolioId: 2, projectId: null, total: 1 },
    ]);
    const { items } = await service.list({ page: 1 });
    expect(items.map(({ targetReports }) => targetReports)).toEqual([
      2, 3, 1, 3,
    ]);
    expect(countByTargets).toHaveBeenCalledExactlyOnceWith([1, 2]);
  });

  it('counts nothing for a deleted target', async () => {
    findPage.mockResolvedValue([
      [
        { portfolioId: null, projectId: null, projectSlug: null },
        { portfolioId: 1, projectId: null, projectSlug: 'game' },
      ],
      2,
    ]);
    countByTargets.mockResolvedValue([
      { portfolioId: 1, projectId: null, total: 5 },
    ]);
    const { items } = await service.list({ page: 1 });
    expect(items.map(({ targetReports }) => targetReports)).toEqual([
      null,
      null,
    ]);
    expect(countByTargets).toHaveBeenCalledWith([1]);
  });

  it('counts the target of a resolved report', async () => {
    findById.mockResolvedValue({
      portfolioId: 1,
      projectId: 7,
      projectSlug: 'game',
    });
    countByTargets.mockResolvedValue([
      { portfolioId: 1, projectId: 7, total: 4 },
    ]);
    await expect(service.resolve(4, 'dismissed')).resolves.toMatchObject({
      targetReports: 4,
    });
  });

  it('refuses an unknown report', async () => {
    findById.mockResolvedValue(null);
    await expect(service.resolve(4, 'actioned')).rejects.toThrow(
      ReportNotFoundException,
    );
  });
});
