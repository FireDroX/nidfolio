import type { CvAnalysisService } from '../../cv-imports/services/cv-analysis.service.js';
import { AiUsageService } from './ai-usage.service.js';

describe('AiUsageService', () => {
  const findDay = vi.fn();

  function service(enabled: boolean): AiUsageService {
    return new AiUsageService({ findDay }, {
      enabled,
    } as unknown as CvAnalysisService);
  }

  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
    findDay.mockResolvedValue({ imports: 3, neurons: 1234.5 });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('gives nothing, without reading anything, when import is not configured', async () => {
    await expect(service(false).getToday()).resolves.toEqual({ usage: null });
    expect(findDay).not.toHaveBeenCalled();
  });

  it('gives the figures of the day with their limits, neurons rounded', async () => {
    await expect(service(true).getToday()).resolves.toEqual({
      usage: {
        imports: 3,
        maxImports: 100,
        neurons: 1235,
        maxNeurons: 10_000,
      },
    });
  });

  it.each([
    ['2026-12-30T23:59:59.999Z', '2026-12-30'],
    ['2026-12-31T00:00:00.000Z', '2026-12-31'],
  ])('reads at %s the UTC day %s', async (now, day) => {
    vi.setSystemTime(new Date(now));
    await service(true).getToday();
    expect(findDay).toHaveBeenCalledWith(day);
  });
});
