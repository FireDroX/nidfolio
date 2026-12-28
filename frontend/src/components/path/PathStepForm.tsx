import { useRef } from 'react'
import {
  PATH_STEP_KINDS,
  PATH_STEPS_MAX,
  STEP_DESCRIPTION_MAX,
  STEP_PLACE_MAX,
  STEP_TITLE_MAX,
  type PathStep,
  type PathStepInput,
  type PathStepKind,
  type PathStepPatch,
} from '#api/path-steps'
import type { Locale } from '#api/profile'
import type { ItemFormProps } from '#components/form/CollectionList'
import { EditSection } from '#components/form/EditSection'
import { Field } from '#components/form/Field'
import { TranslatedField } from '#components/form/TranslatedField'
import {
  DATE_MAX,
  DATE_MIN,
  isSame,
  mapServerError,
  toDraft,
  toInput,
  toPatch,
  validate,
  type StepDraft,
} from '#components/path/step-draft'
import { stepTitle } from '#components/path/step-title'
import { Input } from '#components/ui/input'
import { NativeSelect } from '#components/ui/native-select'
import { Textarea } from '#components/ui/textarea'
import { LimitReachedError, type Collection } from '#hooks/useCollection'
import { useEditForm } from '#hooks/useEditForm'
import { texts } from '../../texts'

interface PathStepFormProps extends ItemFormProps<PathStep> {
  collection: Collection<PathStep, PathStepInput, PathStepPatch>
  defaultLocale: Locale
  saveDescribedBy?: string
}

export function PathStepForm({
  item,
  collection,
  defaultLocale,
  saveDescribedBy,
  onSaved,
  onCancel,
  highlighted,
}: PathStepFormProps) {
  const startDate = useRef<HTMLInputElement>(null)
  const endDate = useRef<HTMLInputElement>(null)
  const labels = texts.path

  const form = useEditForm<StepDraft>({
    initial: () => toDraft(item),
    isSame,
    validate: (draft, saved) =>
      validate(draft, item && saved, defaultLocale, {
        startedOn: startDate.current?.validity.badInput,
        endedOn: endDate.current?.validity.badInput,
      }),
    mapServerError: (field, draft, saved) => mapServerError(field, draft, saved, defaultLocale),
    describeFailure: (error) =>
      error instanceof LimitReachedError ? labels.limitReached(PATH_STEPS_MAX) : undefined,
    frozenWhileSaving: true,
    save: async (draft, saved) => {
      const step = item
        ? await collection.update(item.id, toPatch(draft, saved))
        : await collection.create(toInput(draft))
      onSaved(step)
      return toDraft(step)
    },
  })
  const { draft, errors, change } = form

  const translated = (field: 'title' | 'description', max: number) => ({
    value: draft[field],
    max,
    defaultLocale,
    errors: { fr: errors[`${field}.fr`], en: errors[`${field}.en`] },
    onChange: (locale: Locale, value: string) =>
      change({ ...draft, [field]: { ...draft[field], [locale]: value } }, `${field}.${locale}`),
  })

  return (
    <EditSection
      title={item ? labels.editHeading(stepTitle(item, defaultLocale)) : labels.newHeading}
      heading={item ? 'h3' : 'h2'}
      saveLabel={item ? texts.collection.save : texts.collection.create}
      saveDescribedBy={saveDescribedBy}
      form={form}
      onCancel={onCancel}
      highlighted={highlighted}
    >
      <Field label={labels.kind} error={errors.kind}>
        {(control) => (
          <NativeSelect
            {...control}
            value={draft.kind}
            onChange={(event) =>
              change({ ...draft, kind: event.target.value as PathStepKind }, 'kind')
            }
          >
            {PATH_STEP_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {labels.kinds[kind]}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      <TranslatedField
        {...translated('title', STEP_TITLE_MAX)}
        label={labels.stepTitle}
        requiredLocale={defaultLocale}
        hints={{ [defaultLocale]: labels.titleHint }}
      />
      <Field
        label={labels.place}
        limit={{ value: draft.place, max: STEP_PLACE_MAX }}
        hint={labels.placeHint}
        error={errors.place}
      >
        {(control) => (
          <Input
            {...control}
            aria-required
            value={draft.place}
            onChange={(event) => change({ ...draft, place: event.target.value }, 'place')}
          />
        )}
      </Field>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,170px),1fr))] gap-4">
        <Field label={labels.startedOn} error={errors.startedOn}>
          {(control) => (
            <Input
              {...control}
              ref={startDate}
              type="date"
              min={DATE_MIN}
              max={DATE_MAX}
              value={draft.startedOn}
              onChange={(event) =>
                change({ ...draft, startedOn: event.target.value }, 'startedOn', 'endedOn')
              }
            />
          )}
        </Field>
        {!draft.ongoing && (
          <Field label={labels.endedOn} error={errors.endedOn}>
            {(control) => (
              <Input
                {...control}
                ref={endDate}
                type="date"
                min={DATE_MIN}
                max={DATE_MAX}
                value={draft.endedOn}
                onChange={(event) => change({ ...draft, endedOn: event.target.value }, 'endedOn')}
              />
            )}
          </Field>
        )}
      </div>
      <label className="flex min-h-10 items-center gap-2 self-start text-sm font-medium">
        <input
          type="checkbox"
          className="size-5 shrink-0 accent-primary"
          checked={draft.ongoing}
          onChange={(event) =>
            change({ ...draft, ongoing: event.target.checked }, 'startedOn', 'endedOn')
          }
        />
        {labels.ongoing[draft.kind]}
      </label>
      <TranslatedField
        {...translated('description', STEP_DESCRIPTION_MAX)}
        label={labels.description}
        rows={5}
        hints={{ [defaultLocale]: labels.descriptionHint }}
      />
      <Field label={labels.stack} hint={labels.stackHint} error={errors.stack}>
        {(control) => (
          <Textarea
            {...control}
            rows={4}
            value={draft.stack}
            onChange={(event) => change({ ...draft, stack: event.target.value }, 'stack')}
          />
        )}
      </Field>
    </EditSection>
  )
}
