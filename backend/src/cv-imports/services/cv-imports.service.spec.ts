import {
  fakeUpload,
  fileForm,
  multipart,
} from '../../../test/support/multipart.js';
import { InvalidSessionException } from '../../common/exceptions/auth/invalid-session.exception.js';
import { CvAnalysisRateLimitedException } from '../../common/exceptions/cv-imports/cv-analysis-rate-limited.exception.js';
import { CvAnalysisUnavailableException } from '../../common/exceptions/cv-imports/cv-analysis-unavailable.exception.js';
import { CvImportHourlyLimitException } from '../../common/exceptions/cv-imports/cv-import-hourly-limit.exception.js';
import { CvImportQuotaReachedException } from '../../common/exceptions/cv-imports/cv-import-quota-reached.exception.js';
import { CvImportsDisabledException } from '../../common/exceptions/cv-imports/cv-imports-disabled.exception.js';
import { UnreadableCvException } from '../../common/exceptions/cv-imports/unreadable-cv.exception.js';
import { UploadInProgressException } from '../../common/exceptions/projects/upload-in-progress.exception.js';
import { InvalidRequestException } from '../../common/exceptions/validation/invalid-request.exception.js';
import type { Origins } from '../../origins/origins.interface.js';
import type { CvProposal } from '../cv-proposal.interface.js';
import type {
  CvImportCall,
  CvImportRepository,
  CvImportUsage,
} from '../persistence/cv-import.repository.js';
import type { CvAnalysisService } from './cv-analysis.service.js';
import { CvExtractionService } from './cv-extraction.service.js';
import { CvImportsService } from './cv-imports.service.js';
import type { PdfTextReaderService } from './pdf-text-reader.service.js';

const USER = 7;
const NOW = new Date('2026-12-30T12:00:00.000Z');
const PROPOSAL = { toReview: ['next'] } as unknown as CvProposal;
const CONTENTS = { text: 'text of the CV', links: ['https://camille.dev/'] };

describe('CvImportsService', () => {
  const steps: string[] = [];
  const find = vi.fn<CvImportRepository['find']>();
  const findUsage = vi.fn<CvImportRepository['findUsage']>();
  const reserve = vi.fn<CvImportRepository['reserve']>();
  const addNeurons = vi.fn<CvImportRepository['addNeurons']>();
  const saveProposal = vi.fn<CvImportRepository['saveProposal']>();
  const extract = vi.fn<CvExtractionService['extract']>();
  const analyse = vi.fn<CvAnalysisService['analyse']>();
  const clock = vi.fn<() => Date>();
  let usage: CvImportUsage;
  let analysis: { enabled: boolean; model: string | null };
  let service: CvImportsService;

  const request = () => fakeUpload(Buffer.alloc(0));

  function build(extraction: Pick<CvExtractionService, 'extract'>) {
    return new CvImportsService(
      {
        find,
        findUsage,
        reserve,
        addNeurons,
        saveProposal,
      } as unknown as CvImportRepository,
      clock,
      { appName: 'Example' } as Origins,
      extraction as CvExtractionService,
      Object.assign(analysis, { analyse }) as unknown as CvAnalysisService,
    );
  }

  const propose = () => service.propose(USER, request());

  async function refusalOf<T>(promise: Promise<unknown>): Promise<T> {
    return promise.then(
      () => expect.fail('the import was accepted'),
      (error: unknown) => error as T,
    );
  }

  beforeEach(() => {
    vi.resetAllMocks();
    steps.length = 0;
    usage = { lastCallAt: null, callsOfTheDay: 0 };
    analysis = { enabled: true, model: '@cf/example/model' };
    clock.mockReturnValue(NOW);
    findUsage.mockImplementation(() => {
      steps.push('findUsage');
      return Promise.resolve(usage);
    });
    extract.mockImplementation(() => {
      steps.push('extract');
      return Promise.resolve(CONTENTS as never);
    });
    reserve.mockImplementation((_call: CvImportCall, assertAllowed) => {
      steps.push('reserve');
      return Promise.resolve().then(() => assertAllowed(usage));
    });
    analyse.mockImplementation(() => {
      steps.push('analyse');
      return Promise.resolve({ proposal: PROPOSAL, neurons: 42.5 });
    });
    addNeurons.mockImplementation(() => {
      steps.push('addNeurons');
      return Promise.resolve();
    });
    saveProposal.mockImplementation(() => {
      steps.push('saveProposal');
      return Promise.resolve();
    });
    service = build({ extract });
  });

  it('says whether it is available and which model it calls', () => {
    expect(service.availability()).toEqual({
      available: true,
      model: '@cf/example/model',
    });
    analysis.enabled = false;
    analysis.model = null;
    expect(service.availability()).toEqual({ available: false, model: null });
  });

  const stored = (
    expiresAt: Date | null,
    proposal = expiresAt && PROPOSAL,
  ) => ({
    userId: USER,
    lastCallAt: NOW,
    proposal,
    expiresAt,
  });

  it.each([
    ['live', new Date(NOW.getTime() + 1000), PROPOSAL],
    ['expired at this very moment', NOW, null],
  ])('reads a proposal that is %s', async (_, expiresAt, proposal) => {
    find.mockResolvedValue(stored(expiresAt, PROPOSAL));
    await expect(service.findProposal(USER)).resolves.toEqual({
      proposal,
      expiresAt,
    });
    expect(find).toHaveBeenCalledWith(USER);
  });

  it.each([
    ['no import at all', null],
    ['an import without a proposal', stored(null)],
  ])('has no proposal to read with %s', async (_, found) => {
    find.mockResolvedValue(found);
    await expect(service.findProposal(USER)).resolves.toEqual({
      proposal: null,
      expiresAt: null,
    });
  });

  it('still reads the pending proposal when the import is turned off', async () => {
    analysis.enabled = false;
    const expiresAt = new Date(NOW.getTime() + 1000);
    find.mockResolvedValue(stored(expiresAt));
    await expect(service.findProposal(USER)).resolves.toEqual({
      proposal: PROPOSAL,
      expiresAt,
    });
    expect(steps).toEqual([]);
  });

  it('checks, reads, reserves, asks, counts then saves the proposal for a day', async () => {
    await expect(propose()).resolves.toEqual({
      proposal: PROPOSAL,
      expiresAt: new Date('2026-12-31T12:00:00.000Z'),
    });
    expect(steps).toEqual([
      'findUsage',
      'extract',
      'reserve',
      'analyse',
      'addNeurons',
      'saveProposal',
    ]);
    expect(findUsage).toHaveBeenCalledWith(USER, '2026-12-30');
    expect(reserve).toHaveBeenCalledWith(
      { userId: USER, day: '2026-12-30', calledAt: NOW },
      expect.any(Function),
    );
    expect(analyse).toHaveBeenCalledWith(CONTENTS.text, CONTENTS.links);
    expect(addNeurons).toHaveBeenCalledWith('2026-12-30', 42.5);
    expect(saveProposal).toHaveBeenCalledWith(
      USER,
      PROPOSAL,
      new Date('2026-12-31T12:00:00.000Z'),
    );
  });

  it('gives and saves an expiry rounded down to the second', async () => {
    clock.mockReturnValue(new Date('2026-12-30T12:00:00.987Z'));
    const expiresAt = new Date('2026-12-31T12:00:00.000Z');
    await expect(propose()).resolves.toHaveProperty('expiresAt', expiresAt);
    expect(saveProposal).toHaveBeenCalledWith(USER, PROPOSAL, expiresAt);
  });

  it('counts the neurons on the day of the reservation, past midnight too', async () => {
    clock
      .mockReturnValueOnce(new Date('2026-12-30T23:59:58.000Z'))
      .mockReturnValueOnce(new Date('2026-12-30T23:59:59.000Z'))
      .mockReturnValue(new Date('2026-12-31T00:01:00.000Z'));
    await propose();
    expect(addNeurons).toHaveBeenCalledWith('2026-12-30', 42.5);
    expect(saveProposal).toHaveBeenCalledWith(
      USER,
      PROPOSAL,
      new Date('2027-01-01T00:01:00.000Z'),
    );
  });

  it('receives nothing when it is off', async () => {
    analysis.enabled = false;
    await expect(propose()).rejects.toThrow(CvImportsDisabledException);
    expect(steps).toEqual([]);
  });

  it.each([
    ['nothing', undefined],
    ['false', 'false'],
  ])('sends nothing with a consent of %s', async (_, consent) => {
    const read = vi.fn();
    service = build(
      new CvExtractionService({ read } as unknown as PdfTextReaderService),
    );
    const body =
      consent === undefined
        ? fileForm('%PDF-')
        : multipart(
            { name: 'file', filename: 'cv.pdf', content: '%PDF-' },
            { name: 'consent', content: consent },
          );
    await expect(service.propose(USER, fakeUpload(body))).rejects.toThrow(
      InvalidRequestException,
    );
    expect(read).not.toHaveBeenCalled();
    expect(reserve).not.toHaveBeenCalled();
    expect(analyse).not.toHaveBeenCalled();
  });

  it.each([
    [0, 3600],
    [1000, 3599],
    [3_599_500, 1],
    [3_599_999, 1],
  ])(
    'asks to wait when the last call was %i ms ago',
    async (elapsed, seconds) => {
      usage.lastCallAt = new Date(NOW.getTime() - elapsed);
      const refusal = await refusalOf<CvImportHourlyLimitException>(propose());
      expect(refusal).toBeInstanceOf(CvImportHourlyLimitException);
      expect(refusal.retryAfterSeconds).toBe(seconds);
      expect(steps).toEqual(['findUsage']);
    },
  );

  it('accepts a call one hour after the last one, and the 100th of the day', async () => {
    usage = {
      lastCallAt: new Date(NOW.getTime() - 3_600_000),
      callsOfTheDay: 99,
    };
    await expect(propose()).resolves.toHaveProperty('proposal', PROPOSAL);
  });

  it('refuses the 101st call of the day with the name of the product', async () => {
    usage.callsOfTheDay = 100;
    const refusal = await refusalOf<CvImportQuotaReachedException>(propose());
    expect(refusal).toBeInstanceOf(CvImportQuotaReachedException);
    expect(refusal.getStatus()).toBe(503);
    expect(refusal.getResponse()).toEqual({
      message:
        'Example is a student product with a very small budget. The AI quota is reached for today: try again tomorrow, or fill in your portfolio by hand',
      code: 'cv_import_quota_reached',
    });
    expect(steps).toEqual(['findUsage']);
  });

  it('gives the delay of the hour before the limit of the day', async () => {
    usage = { lastCallAt: NOW, callsOfTheDay: 100 };
    await expect(propose()).rejects.toThrow(CvImportHourlyLimitException);
  });

  it('does not count a refused PDF', async () => {
    extract.mockRejectedValue(new UnreadableCvException());
    await expect(propose()).rejects.toThrow(UnreadableCvException);
    expect(reserve).not.toHaveBeenCalled();
    expect(analyse).not.toHaveBeenCalled();
  });

  it('checks the limits again when it reserves the call', async () => {
    extract.mockImplementation(() => {
      usage.callsOfTheDay = 100;
      return Promise.resolve(CONTENTS as never);
    });
    await expect(propose()).rejects.toThrow(CvImportQuotaReachedException);
    expect(analyse).not.toHaveBeenCalled();
    expect(addNeurons).not.toHaveBeenCalled();
  });

  it('keeps the previous proposal and counts the neurons of a failed call', async () => {
    const failure = new CvAnalysisUnavailableException(7);
    analyse.mockRejectedValue(failure);
    await expect(propose()).rejects.toBe(failure);
    expect(addNeurons).toHaveBeenCalledWith('2026-12-30', 7);
    expect(saveProposal).not.toHaveBeenCalled();
  });

  it('answers the quota of the day when Cloudflare has none left', async () => {
    analyse.mockRejectedValue(new CvAnalysisRateLimitedException(3));
    await expect(propose()).rejects.toThrow(CvImportQuotaReachedException);
    expect(addNeurons).toHaveBeenCalledWith('2026-12-30', 3);
    expect(saveProposal).not.toHaveBeenCalled();
  });

  it('passes on any other failure of the analysis', async () => {
    const failure = new TypeError('boom');
    analyse.mockRejectedValue(failure);
    await expect(propose()).rejects.toBe(failure);
    expect(addNeurons).not.toHaveBeenCalled();
    expect(saveProposal).not.toHaveBeenCalled();
  });

  it('counts the neurons even when the account went away during the call', async () => {
    saveProposal.mockRejectedValue(new InvalidSessionException());
    await expect(propose()).rejects.toThrow(InvalidSessionException);
    expect(addNeurons).toHaveBeenCalledWith('2026-12-30', 42.5);
  });

  it('takes one import of an account at a time', async () => {
    const gate = Promise.withResolvers<never>();
    extract.mockReturnValue(gate.promise);
    const first = propose();
    await expect(propose()).rejects.toThrow(UploadInProgressException);
    gate.reject(new UnreadableCvException());
    await expect(first).rejects.toThrow(UnreadableCvException);
    extract.mockResolvedValue(CONTENTS as never);
    await expect(propose()).resolves.toHaveProperty('proposal');
  });
});
