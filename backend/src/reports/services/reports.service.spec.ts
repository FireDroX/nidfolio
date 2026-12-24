import { ReportNotFoundException } from '../../common/exceptions/reports/report-not-found.exception.js';
import type { Report } from '../entities/report.entity.js';
import { REPORT_PAGE_SIZE, ReportsService } from './reports.service.js';

describe('ReportsService', () => {
  const findPage = vi.fn();
  const findById = vi.fn();
  const resolveOpen = vi.fn();
  const service = new ReportsService({
    findPage,
    findById,
    resolveOpen,
    deleteResolvedBefore: vi.fn(),
  });

  beforeEach(() => vi.resetAllMocks());

  it('lists one page of a fixed size with the total', async () => {
    const report = { id: 4 } as Report;
    findPage.mockResolvedValue([[report], 21]);
    await expect(service.list({ status: 'open', page: 2 })).resolves.toEqual({
      items: [report],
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
    await expect(service.resolve(4, 'actioned')).resolves.toBe(report);
    expect(resolveOpen).toHaveBeenCalledWith(4, 'actioned', expect.any(Date));
  });

  it('returns a resolved report as it was', async () => {
    const report = { id: 4, status: 'dismissed' } as Report;
    findById.mockResolvedValue(report);
    await expect(service.resolve(4, 'actioned')).resolves.toBe(report);
  });

  it('refuses an unknown report', async () => {
    findById.mockResolvedValue(null);
    await expect(service.resolve(4, 'actioned')).rejects.toThrow(
      ReportNotFoundException,
    );
  });
});
