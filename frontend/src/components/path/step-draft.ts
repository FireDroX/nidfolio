import {
  STEP_DESCRIPTION_MAX,
  STEP_PLACE_MAX,
  STEP_TITLE_MAX,
  TECHNOLOGIES_MAX,
  TECHNOLOGY_MAX,
  type PathStep,
  type PathStepInput,
  type PathStepKind,
  type PathStepPatch,
} from '#api/path-steps'
import { LOCALES, type Locale } from '#api/profile'
import type { FieldErrors } from '#hooks/useEditForm'
import { lengthError } from '#lib/length-error'
import { texts } from '../../texts'

export const DATE_MIN = '1900-01-01'
export const DATE_MAX = '2099-12-31'

export interface StepDraft {
  kind: PathStepKind
  title: Record<Locale, string>
  place: string
  startedOn: string
  ongoing: boolean
  endedOn: string
  description: Record<Locale, string>
  stack: string
}

interface IncompleteDates {
  startedOn?: boolean
  endedOn?: boolean
}

const BLANK: StepDraft = {
  kind: 'education',
  title: { fr: '', en: '' },
  place: '',
  startedOn: '',
  ongoing: false,
  endedOn: '',
  description: { fr: '', en: '' },
  stack: '',
}

export function toDraft(step?: PathStep): StepDraft {
  if (!step) {
    return BLANK
  }
  const { kind, title, place, startedOn, endedOn, description, stack } = step
  return {
    kind,
    title: { fr: title.fr ?? '', en: title.en ?? '' },
    place,
    startedOn: startedOn ?? '',
    ongoing: startedOn !== null && endedOn === null,
    endedOn: endedOn ?? '',
    description: { fr: description.fr ?? '', en: description.en ?? '' },
    stack: stack.join('\n'),
  }
}

const parseStack = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

const sentEnd = ({ ongoing, endedOn }: StepDraft) => (ongoing ? null : endedOn || null)

const changedLocales = (draft: StepDraft, saved: StepDraft, field: 'title' | 'description') =>
  LOCALES.filter((locale) => draft[field][locale] !== saved[field][locale])

export function toPatch(draft: StepDraft, saved: StepDraft): PathStepPatch {
  const patch: PathStepPatch = {}
  if (draft.kind !== saved.kind) {
    patch.kind = draft.kind
  }
  if (draft.place !== saved.place) {
    patch.place = draft.place
  }
  for (const field of ['title', 'description'] as const) {
    const locales = changedLocales(draft, saved, field)
    if (locales.length > 0) {
      patch[field] = Object.fromEntries(
        locales.map((locale) => [locale, draft[field][locale].trim() ? draft[field][locale] : null]),
      )
    }
  }
  if (draft.startedOn !== saved.startedOn) {
    patch.startedOn = draft.startedOn || null
  }
  if (sentEnd(draft) !== sentEnd(saved)) {
    patch.endedOn = sentEnd(draft)
  }
  const stack = parseStack(draft.stack)
  if (stack.join('\n') !== parseStack(saved.stack).join('\n')) {
    patch.stack = stack
  }
  return patch
}

export function toInput(draft: StepDraft): PathStepInput {
  return { ...toPatch(draft, BLANK), kind: draft.kind, place: draft.place }
}

export const isSame = (draft: StepDraft, saved: StepDraft) =>
  Object.keys(toPatch(draft, saved)).length === 0

function dateError(value: string, incomplete?: boolean) {
  if (incomplete) {
    return texts.path.dateIncomplete
  }
  const inRange = value.length === DATE_MIN.length && value >= DATE_MIN && value <= DATE_MAX
  return value && !inRange ? texts.path.dateRefused : undefined
}

function periodErrors(draft: StepDraft, incomplete: IncompleteDates) {
  const { kind, startedOn, ongoing } = draft
  const endedOn = ongoing ? '' : draft.endedOn
  const errors: FieldErrors = {}
  const startError = dateError(startedOn, incomplete.startedOn)
  const endError = ongoing ? undefined : dateError(endedOn, incomplete.endedOn)
  if (startError) {
    errors.startedOn = startError
  } else if (ongoing && !startedOn) {
    errors.startedOn = texts.path.startRequired(texts.path.ongoing[kind])
  }
  if (endError) {
    errors.endedOn = endError
  } else if (!ongoing && startedOn && !endedOn) {
    errors.endedOn = texts.path.endRequired(texts.path.ongoing[kind])
  } else if (!startError && startedOn && endedOn && endedOn < startedOn) {
    errors.endedOn = texts.path.endBeforeStart
  }
  return errors
}

function stackError(text: string) {
  const technologies = parseStack(text)
  if (technologies.length > TECHNOLOGIES_MAX) {
    return texts.path.tooManyTechnologies(TECHNOLOGIES_MAX, technologies.length)
  }
  const long = technologies.find((technology) => lengthError(technology, TECHNOLOGY_MAX))
  return long && texts.path.technologyTooLong(long, TECHNOLOGY_MAX)
}

export function validate(
  draft: StepDraft,
  saved: StepDraft | undefined,
  defaultLocale: Locale,
  incomplete: IncompleteDates,
) {
  const errors = periodErrors(draft, incomplete)
  const check = (key: string, value: string, max: number) => {
    const error = lengthError(value, max)
    if (error) {
      errors[key] = error
    }
  }
  for (const locale of LOCALES) {
    check(`title.${locale}`, draft.title[locale], STEP_TITLE_MAX)
    check(`description.${locale}`, draft.description[locale], STEP_DESCRIPTION_MAX)
  }
  check('place', draft.place, STEP_PLACE_MAX)
  const titleSent = !saved || changedLocales(draft, saved, 'title').length > 0
  if (titleSent && !draft.title[defaultLocale].trim()) {
    errors[`title.${defaultLocale}`] = texts.path.titleRequired
  }
  if (!draft.place.trim()) {
    errors.place = texts.path.placeRequired
  }
  const technologies = stackError(draft.stack)
  if (technologies) {
    errors.stack = technologies
  }
  return errors
}

export function mapServerError(
  field: string,
  draft: StepDraft,
  saved: StepDraft,
  defaultLocale: Locale,
): FieldErrors | undefined {
  if (field === 'title' || field === 'description') {
    const locales = changedLocales(draft, saved, field)
    const locale = locales.length === 1 ? locales[0] : defaultLocale
    return locales.length > 0 ? { [`${field}.${locale}`]: texts.form.refused } : undefined
  }
  if (field === 'endedOn' && draft.ongoing) {
    return { startedOn: texts.path.storedEndBeforeStart(texts.path.ongoing[draft.kind]) }
  }
  const messages: FieldErrors = {
    kind: texts.form.refused,
    place: texts.form.refused,
    startedOn: texts.path.dateRefused,
    endedOn: texts.path.endBeforeStart,
    stack: texts.form.refused,
  }
  return Object.hasOwn(messages, field) ? { [field]: messages[field] } : undefined
}
