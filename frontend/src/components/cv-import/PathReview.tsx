import type { ReactNode, Ref } from 'react'
import type { CvPathStep, CvProposal } from '#api/cv-imports'
import { STEP_PLACE_MAX, type PathStep } from '#api/path-steps'
import type { Locale } from '#api/profile'
import {
  Names,
  Note,
  ReplaceSection,
  ReviewBadge,
  Translated,
  Value,
} from '#components/cv-import/parts'
import { Field } from '#components/form/Field'
import { formatMonth, formatPeriod } from '#components/path/step-period'
import { Input } from '#components/ui/input'
import { stepsMissingPlace, type CvChoices } from '#lib/cv-review'
import { texts } from '../../texts'

const labels = texts.cvImport.review
const DATES = ['startedOn', 'endedOn'] as const

interface StepProps {
  step: PathStep | CvPathStep
  path?: string
  toReview?: ReadonlySet<string>
  into?: Locale
  place: ReactNode
}

function Dates({ step, path, toReview }: Pick<StepProps, 'step' | 'path' | 'toReview'>) {
  const flagged = (date: (typeof DATES)[number]) => Boolean(toReview?.has(`${path}.${date}`))
  if (!DATES.some(flagged)) {
    const period = formatPeriod(step)
    return period && <p>{period}</p>
  }
  return DATES.map((date) => {
    const value = step[date]
    const text = value ? formatMonth(value) : flagged(date) && labels.dateNotUnderstood
    return (
      text && <Value key={date} label={texts.path[date]} value={text} flagged={flagged(date)} />
    )
  })
}

function Step({ step, path, toReview, into, place }: StepProps) {
  return (
    <li className="flex min-w-0 flex-col gap-1 border-b pb-3 last:border-b-0 last:pb-0">
      <p className="text-sm text-muted-foreground">{texts.path.kinds[step.kind]}</p>
      <div className="font-semibold">
        <Translated text={step.title} path={`${path}.title`} toReview={toReview} into={into} />
      </div>
      {place}
      <Dates step={step} path={path} toReview={toReview} />
      <Translated text={step.description} path={`${path}.description`} toReview={toReview} />
      <Names
        label={texts.path.stack}
        names={step.stack.map((name, index) => ({
          name,
          flagged: toReview?.has(`${path}.stack.${index}`),
        }))}
      />
    </li>
  )
}

interface PathReviewProps {
  current: PathStep[]
  proposal: CvProposal
  defaultLocale: Locale
  proposes: boolean
  toReview: ReadonlySet<string>
  checked: boolean
  places: CvChoices['places']
  errors: Partial<Record<string, string>>
  field: (key: string) => Ref<HTMLInputElement>
  onChange: (replace: boolean) => void
  onPlace: (index: number, place: string) => void
}

export function PathReview({
  current,
  proposal,
  defaultLocale,
  toReview,
  places,
  errors,
  field,
  onPlace,
  ...choice
}: PathReviewProps) {
  const titleOf = ({ title }: CvPathStep) => title[defaultLocale] ?? Object.values(title)[0]
  const missing = stepsMissingPlace(proposal, places).map((index) => titleOf(proposal.path[index]))

  return (
    <ReplaceSection
      {...choice}
      title={texts.layout.path}
      note={labels.pathReplaces}
      blocked={missing.length > 0 ? labels.missingPlaces(missing) : undefined}
      current={
        current.length === 0 ? (
          <Note>{labels.none}</Note>
        ) : (
          <ul className="flex flex-col gap-3">
            {current.map((step) => (
              <Step
                key={step.id}
                step={step}
                place={<Value label={texts.path.place} value={step.place} />}
              />
            ))}
          </ul>
        )
      }
      proposed={
        <ul className="flex flex-col gap-3">
          {proposal.path.map((step, index) => {
            const path = `path.${index}`
            const flagged = toReview.has(`${path}.place`)
            const typed = places[index] ?? ''
            return (
              <Step
                key={index}
                step={step}
                path={path}
                toReview={toReview}
                into={defaultLocale}
                place={
                  step.place === null ? (
                    <Field
                      label={labels.placeOf(titleOf(step))}
                      limit={{ value: typed.trim(), max: STEP_PLACE_MAX }}
                      hint={
                        <>
                          {labels.noPlace}
                          <ReviewBadge flagged={flagged} />
                        </>
                      }
                      error={errors[`${path}.place`]}
                    >
                      {(control) => (
                        <Input
                          {...control}
                          ref={field(`${path}.place`)}
                          value={typed}
                          onChange={(event) => onPlace(index, event.target.value)}
                        />
                      )}
                    </Field>
                  ) : (
                    <Value label={texts.path.place} value={step.place} flagged={flagged} />
                  )
                }
              />
            )
          })}
        </ul>
      }
    />
  )
}
