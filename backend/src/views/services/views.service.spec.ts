import { Logger } from '@nestjs/common';
import type { PortfoliosService } from '../../portfolios/services/portfolios.service.js';
import type { ViewRepository } from '../persistence/view.repository.js';
import { ViewsService } from './views.service.js';

describe('ViewsService', () => {
  const record = vi.fn<ViewRepository['record']>();
  const sumSince = vi.fn<ViewRepository['sumSince']>();
  const getOwn = vi.fn();
  const service = new ViewsService({ record, sumSince }, {
    getOwn,
  } as unknown as PortfoliosService);

  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-15T23:30:00-02:00'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('records a view under the UTC day', async () => {
    await service.record('ada');
    expect(record).toHaveBeenCalledExactlyOnceWith('ada', '2026-03-16');
  });

  it.each(['', 'ab', 'Ada', 'ada ', 'a_b', 'admin', 'a'.repeat(31)])(
    'records nothing for %j',
    async (username) => {
      await service.record(username);
      expect(record).not.toHaveBeenCalled();
    },
  );

  it('logs only the reason of a failure', async () => {
    const log = vi.spyOn(Logger.prototype, 'error').mockReturnValue();
    record.mockRejectedValue(
      Object.assign(new Error('private ada'), { code: 'ER_NO_SUCH_TABLE' }),
    );
    await expect(service.record('ada')).resolves.toBeUndefined();
    expect(log.mock.calls).toEqual([
      ['A view could not be recorded: ER_NO_SUCH_TABLE'],
    ]);
  });

  it('counts the 30 days ending today for the portfolio of the account', async () => {
    getOwn.mockResolvedValue({ id: 7 });
    sumSince.mockResolvedValue(12);
    await expect(service.countRecent(3)).resolves.toEqual({
      days: 30,
      total: 12,
    });
    expect(getOwn).toHaveBeenCalledWith(3);
    expect(sumSince).toHaveBeenCalledWith(7, '2026-02-15');
  });
});
