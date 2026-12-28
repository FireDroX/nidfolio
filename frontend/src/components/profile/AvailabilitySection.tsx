import { useRef } from 'react'
import { LOOKING_FOR, saveAvailability, type LookingFor, type Profile } from '#api/profile'
import { EditSection } from '#components/form/EditSection'
import { Field } from '#components/form/Field'
import { Input } from '#components/ui/input'
import { NativeSelect } from '#components/ui/native-select'
import { useEditForm, type FieldErrors } from '#hooks/useEditForm'
import { texts } from '../../texts'

const DATE_MIN = '2000-01-01'
const DATE_MAX = '2099-12-31'
const MONTHS_MIN = 1
const MONTHS_MAX = 60

interface Draft {
  lookingFor: LookingFor | ''
  availableFrom: string
  durationMonths: string
}

function toDraft({ availability }: Profile): Draft {
  return {
    lookingFor: availability?.lookingFor ?? '',
    availableFrom: availability?.availableFrom ?? '',
    durationMonths: availability?.durationMonths?.toString() ?? '',
  }
}

function isSame(draft: Draft, saved: Draft) {
  return (
    draft.lookingFor === saved.lookingFor &&
    (draft.lookingFor === '' ||
      (draft.availableFrom === saved.availableFrom &&
        draft.durationMonths === saved.durationMonths))
  )
}

const isDateInRange = (date: string) =>
  date.length === DATE_MIN.length && date >= DATE_MIN && date <= DATE_MAX

function isDuration(text: string) {
  const months = Number(text)
  return /^\d+$/.test(text) && months >= MONTHS_MIN && months <= MONTHS_MAX
}

export function AvailabilitySection({
  profile,
  saveDescribedBy,
  onSaved,
}: {
  profile: Profile
  saveDescribedBy?: string
  onSaved: () => void
}) {
  const date = useRef<HTMLInputElement>(null)
  const labels = texts.profile.availability

  const validate = ({ lookingFor, availableFrom, durationMonths }: Draft) => {
    const errors: FieldErrors = {}
    if (lookingFor === '') {
      return errors
    }
    if (date.current?.validity.badInput) {
      errors.availableFrom = labels.dateIncomplete
    } else if (availableFrom && !isDateInRange(availableFrom)) {
      errors.availableFrom = labels.dateRefused
    }
    if (durationMonths.trim() && !isDuration(durationMonths.trim())) {
      errors.durationMonths = labels.durationRefused
    }
    return errors
  }

  const form = useEditForm<Draft>({
    initial: () => toDraft(profile),
    isSame,
    validate,
    save: async ({ lookingFor, availableFrom, durationMonths }) => {
      const updated = await saveAvailability(
        lookingFor === ''
          ? null
          : {
              lookingFor,
              availableFrom: availableFrom || null,
              durationMonths: durationMonths.trim() ? Number(durationMonths) : null,
            },
      )
      onSaved()
      return toDraft(updated)
    },
    mapServerError: (field): FieldErrors | undefined => {
      const messages: FieldErrors = {
        lookingFor: texts.form.refused,
        availableFrom: labels.dateRefused,
        durationMonths: labels.durationRefused,
      }
      return Object.hasOwn(messages, field) ? { [field]: messages[field] } : undefined
    },
  })
  const { draft, errors, change } = form

  return (
    <EditSection
      title={labels.heading}
      intro={labels.intro}
      saveLabel={labels.save}
      saveDescribedBy={saveDescribedBy}
      form={form}
    >
      <Field label={labels.lookingFor} error={errors.lookingFor}>
        {(control) => (
          <NativeSelect
            {...control}
            value={draft.lookingFor}
            onChange={(event) =>
              change({ ...draft, lookingFor: event.target.value as Draft['lookingFor'] }, 'lookingFor')
            }
          >
            <option value="">{labels.nothing}</option>
            {LOOKING_FOR.map((value) => (
              <option key={value} value={value}>
                {labels.options[value]}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      {draft.lookingFor !== '' && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,230px),1fr))] gap-4">
          <Field label={labels.availableFrom} hint={labels.dateHint} error={errors.availableFrom}>
            {(control) => (
              <Input
                {...control}
                ref={date}
                type="date"
                min={DATE_MIN}
                max={DATE_MAX}
                value={draft.availableFrom}
                onChange={(event) =>
                  change({ ...draft, availableFrom: event.target.value }, 'availableFrom')
                }
              />
            )}
          </Field>
          <Field label={labels.duration} hint={labels.durationHint} error={errors.durationMonths}>
            {(control) => (
              <Input
                {...control}
                inputMode="numeric"
                autoComplete="off"
                value={draft.durationMonths}
                onChange={(event) =>
                  change({ ...draft, durationMonths: event.target.value }, 'durationMonths')
                }
              />
            )}
          </Field>
        </div>
      )}
    </EditSection>
  )
}
