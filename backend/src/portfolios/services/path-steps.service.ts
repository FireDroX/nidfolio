import { Inject, Injectable } from '@nestjs/common';
import { InvalidPathDateException } from '../../common/exceptions/portfolios/invalid-path-date.exception.js';
import { LimitReachedException } from '../../common/exceptions/portfolios/limit-reached.exception.js';
import { MissingStepTitleException } from '../../common/exceptions/portfolios/missing-step-title.exception.js';
import { PathStepNotFoundException } from '../../common/exceptions/portfolios/path-step-not-found.exception.js';
import { StepDatesOutOfOrderException } from '../../common/exceptions/portfolios/step-dates-out-of-order.exception.js';
import { PATH_DATE_PATTERN } from '../../common/variables.global.js';
import { isCalendarDate } from '../calendar-date.js';
import type { CreatePathStepDto } from '../dto/create-path-step.dto.js';
import type { UpdatePathStepDto } from '../dto/update-path-step.dto.js';
import type { TranslatedTextChanges } from '../dto/update-profile.dto.js';
import type { Locale, LocalizedText } from '../entities/localized-text.js';
import type { PathStep } from '../entities/path-step.entity.js';
import type { Portfolio } from '../entities/portfolio.entity.js';
import { parseItemId } from '../item-id.js';
import { TECHNOLOGIES_MAX_COUNT } from '../path.constants.js';
import type {
  PathStepChanges,
  PathStepRepository,
} from '../persistence/path-step.repository.js';
import { mergeText, nullWhenEmpty } from '../translated-text.js';

function readId(id: string): number {
  const itemId = parseItemId(id);
  if (itemId === null) {
    throw new PathStepNotFoundException();
  }
  return itemId;
}

function readDate(
  value: string | null,
  field: 'startedOn' | 'endedOn',
): string | null {
  if (value !== null && !isCalendarDate(value, PATH_DATE_PATTERN)) {
    throw new InvalidPathDateException(field);
  }
  return value;
}

function readStack(stack: string[]): string[] {
  if (stack.length > TECHNOLOGIES_MAX_COUNT) {
    throw new LimitReachedException(
      'technologies',
      TECHNOLOGIES_MAX_COUNT,
      'stack',
    );
  }
  return stack.map((technology) => technology.trim());
}

function mergeDescription(
  current: LocalizedText | null,
  changes: TranslatedTextChanges | null,
): LocalizedText | null {
  return changes === null ? null : nullWhenEmpty(mergeText(current, changes));
}

function assertTitle(title: LocalizedText, defaultLocale: Locale): void {
  if (!title[defaultLocale]) {
    throw new MissingStepTitleException();
  }
}

function assertDatesInOrder(
  startedOn: string | null,
  endedOn: string | null,
): void {
  if (startedOn !== null && endedOn !== null && endedOn < startedOn) {
    throw new StepDatesOutOfOrderException();
  }
}

@Injectable()
export class PathStepsService {
  constructor(
    @Inject('PathStepsRepository')
    private readonly steps: PathStepRepository,
  ) {}

  list(portfolioId: number): Promise<PathStep[]> {
    return this.steps.findAll(portfolioId);
  }

  async get(portfolioId: number, id: string): Promise<PathStep> {
    const step = await this.steps.findOne(portfolioId, readId(id));
    if (step === null) {
      throw new PathStepNotFoundException();
    }
    return step;
  }

  async create(
    { id, defaultLocale }: Portfolio,
    input: CreatePathStepDto,
  ): Promise<PathStep> {
    const title = mergeText(null, input.title);
    assertTitle(title, defaultLocale);
    const startedOn = readDate(input.startedOn ?? null, 'startedOn');
    const endedOn = readDate(input.endedOn ?? null, 'endedOn');
    assertDatesInOrder(startedOn, endedOn);
    return this.steps.create(id, {
      kind: input.kind,
      title,
      place: input.place.trim(),
      startedOn,
      endedOn,
      description: mergeDescription(null, input.description ?? null),
      stack: readStack(input.stack ?? []),
    });
  }

  async update(
    portfolioId: number,
    id: string,
    { title, description, ...input }: UpdatePathStepDto,
  ): Promise<PathStep> {
    const changes: PathStepChanges = {};
    if (input.kind !== undefined) {
      changes.kind = input.kind;
    }
    if (input.place !== undefined) {
      changes.place = input.place.trim();
    }
    if (input.startedOn !== undefined) {
      changes.startedOn = readDate(input.startedOn, 'startedOn');
    }
    if (input.endedOn !== undefined) {
      changes.endedOn = readDate(input.endedOn, 'endedOn');
    }
    if (input.stack !== undefined) {
      changes.stack = readStack(input.stack);
    }
    return this.steps.update(
      portfolioId,
      readId(id),
      (step, { defaultLocale }) => {
        const merged = { ...step, ...changes };
        assertDatesInOrder(merged.startedOn, merged.endedOn);
        const texts: PathStepChanges = {};
        if (title !== undefined) {
          texts.title = mergeText(step.title, title);
          assertTitle(texts.title, defaultLocale);
        }
        if (description !== undefined) {
          texts.description = mergeDescription(step.description, description);
        }
        return { ...changes, ...texts };
      },
    );
  }

  reorder(portfolioId: number, ids: number[]): Promise<PathStep[]> {
    return this.steps.reorder(portfolioId, ids);
  }

  async delete(portfolioId: number, id: string): Promise<void> {
    await this.steps.delete(portfolioId, readId(id));
  }
}
