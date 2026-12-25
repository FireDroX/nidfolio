import { ChallengeFailedException } from '../../common/exceptions/reports/challenge-failed.exception.js';
import { InvalidReporterEmailException } from '../../common/exceptions/reports/invalid-reporter-email.exception.js';
import { ReportNotFoundException } from '../../common/exceptions/reports/report-not-found.exception.js';
import type { Report } from '../entities/report.entity.js';
import { REPORT_PAGE_SIZE, ReportsService } from './reports.service.js';
import type { TurnstileService } from './turnstile.service.js';

describe('ReportsService', () => {
  const findPage = vi.fn();
  const findById = vi.fn();
  const resolveOpen = vi.fn();
  const record = vi.fn();
  const verify = vi.fn();
  const service = new ReportsService(
    {
      record,
      findPage,
      findById,
      resolveOpen,
      deleteResolvedBefore: vi.fn(),
    },
    { verify } as unknown as TurnstileService,
  );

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

    it('does not hide a failed write', async () => {
      record.mockRejectedValue(new Error('database down'));
      await expect(service.submit(report)).rejects.toThrow('database down');
    });
  });
});
