import { InvalidPathDateException } from '../../common/exceptions/portfolios/invalid-path-date.exception.js';
import { LimitReachedException } from '../../common/exceptions/portfolios/limit-reached.exception.js';
import { MissingStepTitleException } from '../../common/exceptions/portfolios/missing-step-title.exception.js';
import { PathStepNotFoundException } from '../../common/exceptions/portfolios/path-step-not-found.exception.js';
import { StepDatesOutOfOrderException } from '../../common/exceptions/portfolios/step-dates-out-of-order.exception.js';
import type { CreatePathStepDto } from '../dto/create-path-step.dto.js';
import type { UpdatePathStepDto } from '../dto/update-path-step.dto.js';
import type { Locale } from '../entities/localized-text.js';
import type { PathStep } from '../entities/path-step.entity.js';
import type { Portfolio } from '../entities/portfolio.entity.js';
import { TECHNOLOGIES_MAX_COUNT } from '../path.constants.js';
import type {
  PathStepChanges,
  PathStepRepository,
} from '../persistence/path-step.repository.js';
import { PathStepsService } from './path-steps.service.js';

const STEP: CreatePathStepDto = {
  kind: 'education',
  title: { fr: 'Licence' },
  place: 'Lyon',
};

describe('PathStepsService', () => {
  const steps = {
    findAll: vi.fn(),
    findOne: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    reorder: vi.fn(),
    delete: vi.fn(),
  } satisfies PathStepRepository;
  const service = new PathStepsService(steps);

  let stored: PathStep;
  let defaultLocale: Locale;
  let written: PathStepChanges | null;

  beforeEach(() => {
    vi.resetAllMocks();
    stored = {
      id: 4,
      kind: 'education',
      title: { fr: 'Licence', en: 'Degree' },
      place: 'Lyon',
      startedOn: '2024-09-01',
      endedOn: '2025-06-30',
      description: { fr: 'Cours', en: 'Courses' },
      stack: ['C'],
    } as PathStep;
    defaultLocale = 'fr';
    written = null;
    steps.update.mockImplementation(
      (
        _portfolioId,
        _id,
        change: (step: PathStep, portfolio: Portfolio) => PathStepChanges,
      ) => {
        written = change(stored, { defaultLocale } as Portfolio);
        return Promise.resolve();
      },
    );
  });

  function create(input: Partial<CreatePathStepDto> = {}) {
    return service.create({ id: 3, defaultLocale } as Portfolio, {
      ...STEP,
      ...input,
    });
  }

  async function update(input: UpdatePathStepDto) {
    await service.update(3, '4', input);
    return written;
  }

  it('creates a current step with nothing optional', async () => {
    await create();
    expect(steps.create).toHaveBeenCalledWith(3, {
      kind: 'education',
      title: { fr: 'Licence' },
      place: 'Lyon',
      startedOn: null,
      endedOn: null,
      description: null,
      stack: [],
    });
  });

  it('trims every text and drops the blank ones', async () => {
    await create({
      title: { fr: ' Licence ', en: '  ' },
      place: ' Lyon ',
      description: { fr: '\n', en: null },
      stack: [' C ', 'Go '],
    });
    expect(steps.create).toHaveBeenCalledWith(
      3,
      expect.objectContaining({
        title: { fr: 'Licence' },
        place: 'Lyon',
        description: null,
        stack: ['C', 'Go'],
      }),
    );
  });

  it.each([
    ['fr', { en: 'Degree' }],
    ['fr', { fr: '  ' }],
    ['en', { fr: 'Licence' }],
  ] as const)(
    'requires a title in %s when creating with %j',
    async (locale, title) => {
      defaultLocale = locale;
      await expect(create({ title })).rejects.toThrow(
        MissingStepTitleException,
      );
      expect(steps.create).not.toHaveBeenCalled();
    },
  );

  it.each([
    [{ startedOn: '2025-02-29' }, InvalidPathDateException],
    [{ endedOn: '1899-12-31' }, InvalidPathDateException],
    [{ startedOn: '2100-01-01' }, InvalidPathDateException],
    [{ endedOn: 'June 2025' }, InvalidPathDateException],
    [
      { startedOn: '2025-01-02', endedOn: '2025-01-01' },
      StepDatesOutOfOrderException,
    ],
  ])('refuses to create with %j', async (dates, error) => {
    await expect(create(dates)).rejects.toThrow(error);
    expect(steps.create).not.toHaveBeenCalled();
  });

  it('accepts a start and an end on the same day', async () => {
    await create({ startedOn: '1900-01-01', endedOn: '1900-01-01' });
    expect(steps.create).toHaveBeenCalledOnce();
  });

  it('limits the technologies on creation and on change', async () => {
    const stack = Array<string>(TECHNOLOGIES_MAX_COUNT + 1).fill('C');
    for (const call of [create({ stack }), update({ stack })]) {
      await expect(call).rejects.toThrow(LimitReachedException);
    }
    expect(steps.create).not.toHaveBeenCalled();
    expect(steps.update).not.toHaveBeenCalled();
  });

  it('only changes what is sent, language by language', async () => {
    await expect(update({ title: { en: ' BSc ' } })).resolves.toEqual({
      title: { fr: 'Licence', en: 'BSc' },
    });
    await expect(update({ description: { fr: ' ' } })).resolves.toEqual({
      description: { en: 'Courses' },
    });
    await expect(update({ kind: 'next', place: ' Paris ' })).resolves.toEqual({
      kind: 'next',
      place: 'Paris',
    });
  });

  it('clears the description, the dates and the technologies', async () => {
    await expect(
      update({ description: null, startedOn: null, endedOn: null, stack: [] }),
    ).resolves.toEqual({
      description: null,
      startedOn: null,
      endedOn: null,
      stack: [],
    });
    await expect(
      update({ description: { fr: null, en: '' } }),
    ).resolves.toEqual({ description: null });
  });

  it('checks the title against the default language only when sent', async () => {
    await expect(update({ title: { fr: null } })).rejects.toThrow(
      MissingStepTitleException,
    );
    defaultLocale = 'en';
    stored.title = { fr: 'Licence' };
    await expect(update({ place: 'Paris' })).resolves.toEqual({
      place: 'Paris',
    });
    await expect(update({ title: { fr: 'BUT' } })).rejects.toThrow(
      MissingStepTitleException,
    );
  });

  it.each([{ startedOn: '2025-07-01' }, { endedOn: '2024-08-31' }])(
    'compares %j with the stored date',
    async (input) => {
      await expect(update(input)).rejects.toThrow(StepDatesOutOfOrderException);
    },
  );

  it.each(['0', '01', '-1', '1.5', '1e3', 'abc', '12345678901', ''])(
    'finds no step under the identifier %j',
    async (id) => {
      for (const call of [
        () => service.get(3, id),
        () => service.update(3, id, { place: 'Lyon' }),
        () => service.delete(3, id),
      ]) {
        await expect(call()).rejects.toThrow(PathStepNotFoundException);
      }
      expect(steps.findOne).not.toHaveBeenCalled();
      expect(steps.update).not.toHaveBeenCalled();
      expect(steps.delete).not.toHaveBeenCalled();
    },
  );

  it('reports a step the portfolio does not have', async () => {
    steps.findOne.mockResolvedValue(null);
    await expect(service.get(3, '4')).rejects.toThrow(
      PathStepNotFoundException,
    );
    expect(steps.findOne).toHaveBeenCalledWith(3, 4);
  });
});
