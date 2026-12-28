import { ChallengeFailedException } from '../../common/exceptions/reports/challenge-failed.exception.js';
import { InvalidReporterEmailException } from '../../common/exceptions/reports/invalid-reporter-email.exception.js';
import { ReportNotFoundException } from '../../common/exceptions/reports/report-not-found.exception.js';
import type { ErrorTrackerService } from '../../monitoring/services/error-tracker.service.js';
import type { Report } from '../entities/report.entity.js';
import { REPORT_PAGE_SIZE, ReportsService } from './reports.service.js';
import type { TurnstileService } from './turnstile.service.js';

describe('ReportsService', () => {
  const findPage = vi.fn();
  const findById = vi.fn();
  const resolveOpen = vi.fn();
  const countByTargets = vi.fn();
  const record = vi.fn();
  const verify = vi.fn();
  const captureReport = vi.fn();
  const service = new ReportsService(
    {
      record,
      findPage,
      findById,
      countByTargets,
      resolveOpen,
      deleteResolvedBefore: vi.fn(),
    },
    { verify } as unknown as TurnstileService,
    { captureReport } as unknown as ErrorTrackerService,
  );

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

  describe('submission', () => {
    const report = {
      portfolio: 'ada',
      reason: 'phishing' as const,
      turnstileToken: 'token',
    };

    it('records it once the challenge is passed', async () => {
      await service.submit({
        ...report,
        project: 'game',
        message: '  Look  ',
        email: ' grace@example.org ',
      });
      expect(verify).toHaveBeenCalledWith('token');
      expect(record).toHaveBeenCalledWith({
        username: 'ada',
        projectSlug: 'game',
        reason: 'phishing',
        message: 'Look',
        reporterEmail: 'grace@example.org',
      });
    });

    it.each([undefined, null, '', '  \n '])(
      'stores nothing for the message and address %j',
      async (value) => {
        await service.submit({ ...report, message: value, email: value });
        expect(record).toHaveBeenCalledWith({
          username: 'ada',
          projectSlug: null,
          reason: 'phishing',
          message: null,
          reporterEmail: null,
        });
      },
    );

    it.each([
      'grace',
      'grace@example',
      'grace@example.org, eve@example.org',
      'Grace <grace@example.org>',
    ])('refuses the address %j before the challenge', async (email) => {
      await expect(service.submit({ ...report, email })).rejects.toThrow(
        InvalidReporterEmailException,
      );
      expect(verify).not.toHaveBeenCalled();
      expect(record).not.toHaveBeenCalled();
    });

    it('records nothing when the challenge is refused', async () => {
      verify.mockRejectedValue(new ChallengeFailedException());
      await expect(service.submit(report)).rejects.toThrow(
        ChallengeFailedException,
      );
      expect(record).not.toHaveBeenCalled();
    });

    it.each([
      { portfolio: 'admin' },
      { portfolio: 'Ada' },
      { portfolio: 'ab' },
      { portfolio: '../ada' },
      { project: 'Game' },
      { project: '-game' },
      { project: 'a/b' },
      { project: 'a'.repeat(61) },
    ])('accepts and ignores the impossible target %j', async (target) => {
      await expect(
        service.submit({ ...report, ...target }),
      ).resolves.toBeUndefined();
      expect(verify).toHaveBeenCalled();
      expect(record).not.toHaveBeenCalled();
    });

    it('announces the first open report of a target', async () => {
      record.mockResolvedValue({ id: 12, isFirstOpen: true });
      await service.submit({
        ...report,
        message: 'private text',
        email: 'grace@example.org',
      });
      expect(captureReport).toHaveBeenCalledExactlyOnceWith({
        id: 12,
        reason: 'phishing',
      });
    });

    it.each([null, { id: 12, isFirstOpen: false }])(
      'announces nothing when the write gives %j',
      async (stored) => {
        record.mockResolvedValue(stored);
        await expect(service.submit(report)).resolves.toBeUndefined();
        expect(captureReport).not.toHaveBeenCalled();
      },
    );

    it('does not hide a failed write', async () => {
      record.mockRejectedValue(new Error('database down'));
      await expect(service.submit(report)).rejects.toThrow('database down');
      expect(captureReport).not.toHaveBeenCalled();
    });
  });
});
