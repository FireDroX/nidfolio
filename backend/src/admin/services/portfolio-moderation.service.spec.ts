import { Logger } from '@nestjs/common';
import { OwnPortfolioSuspensionException } from '../../common/exceptions/portfolios/own-portfolio-suspension.exception.js';
import type { PortfoliosService } from '../../portfolios/services/portfolios.service.js';
import type { PreviewsService } from '../../previews/services/previews.service.js';
import { PortfolioModerationService } from './portfolio-moderation.service.js';

describe('PortfolioModerationService', () => {
  const suspend = vi.fn();
  const liftSuspension = vi.fn();
  const revoke = vi.fn();
  const service = new PortfolioModerationService(
    { suspend, liftSuspension } as unknown as PortfoliosService,
    { revoke } as unknown as PreviewsService,
  );
  const portfolio = { id: 3, userId: 7, username: 'ada' };
  let lines: string[];

  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ now: new Date('2026-12-24T10:00:00Z') });
    lines = [];
    vi.spyOn(Logger.prototype, 'log').mockImplementation((line: string) => {
      lines.push(line);
    });
    suspend.mockResolvedValue({
      portfolio,
      changed: true,
      previousReason: null,
    });
    liftSuspension.mockResolvedValue({
      portfolio,
      changed: true,
      previousReason: 'Phishing',
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('suspends, revokes the previews of the owner and journals', async () => {
    await expect(service.suspend(3, 9, 'Phishing')).resolves.toBe(portfolio);
    expect(suspend).toHaveBeenCalledWith(3, 9, 'Phishing');
    expect(revoke).toHaveBeenCalledWith(7);
    expect(lines).toEqual([
      'Portfolio suspended: administrator 9, portfolio 3, date 2026-12-24T10:00:00.000Z, reason "Phishing"',
    ]);
  });

  it('keeps a reason with line breaks on one line', async () => {
    await service.suspend(3, 9, 'Phishing\nPortfolio suspended: forged');
    expect(lines).toHaveLength(1);
    expect(lines[0]).not.toContain('\n');
    expect(lines[0]).toContain(
      String.raw`reason "Phishing\nPortfolio suspended: forged"`,
    );
  });

  it('journals the lifted reason', async () => {
    await service.lift(3, 9);
    expect(liftSuspension).toHaveBeenCalledWith(3);
    expect(lines).toEqual([
      'Portfolio suspension lifted: administrator 9, portfolio 3, date 2026-12-24T10:00:00.000Z, reason "Phishing"',
    ]);
  });

  it('journals nothing when nothing changes', async () => {
    const unchanged = { portfolio, changed: false, previousReason: null };
    suspend.mockResolvedValue(unchanged);
    liftSuspension.mockResolvedValue(unchanged);
    await service.suspend(3, 9, 'Phishing');
    await service.lift(3, 9);
    expect(lines).toEqual([]);
  });

  it('revokes and journals nothing when the suspension fails', async () => {
    suspend.mockRejectedValue(new OwnPortfolioSuspensionException());
    await expect(service.suspend(3, 7, 'Oops')).rejects.toThrow(
      OwnPortfolioSuspensionException,
    );
    expect(revoke).not.toHaveBeenCalled();
    expect(lines).toEqual([]);
  });
});
