import type { PathStep } from '#api/path-steps'
import type { Locale } from '#api/profile'
import { stepDescription, stepTitle } from '#components/path/step-title'
import { texts } from '../../texts'

const monthFormat = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

const formatMonth = (date: string) => monthFormat.format(new Date(`${date}T00:00:00Z`))

function formatPeriod({ kind, startedOn, endedOn }: PathStep) {
  const labels = texts.path.period
  const start = startedOn && formatMonth(startedOn)
  const end = endedOn && formatMonth(endedOn)
  let period: string | null = null
  if (start && end) {
    period = start === end ? start : labels.range(start, end)
  } else if (start) {
    period = kind === 'next' ? labels.from(start) : labels.since(start)
  } else if (end) {
    period = labels.until(end)
  }
  return period && period.charAt(0).toUpperCase() + period.slice(1)
}

export function PathStepSummary({ step, locale }: { step: PathStep; locale: Locale }) {
  const period = formatPeriod(step)
  const description = stepDescription(step, locale)
  return (
    <>
      <p className="text-sm text-muted-foreground">{texts.path.kinds[step.kind]}</p>
      <h2 className="text-lg">{stepTitle(step, locale)}</h2>
      <p className="text-sm text-muted-foreground">
        {step.place}
        {period && (
          <>
            {' · '}
            <span>{period}</span>
          </>
        )}
      </p>
      {description && (
        <p className="mt-1.5 line-clamp-3 max-w-[62ch] text-[0.9375rem] whitespace-pre-line">
          {description}
        </p>
      )}
    </>
  )
}
