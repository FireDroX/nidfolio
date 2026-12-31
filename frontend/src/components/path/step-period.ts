import type { PathStep } from '#api/path-steps'
import { texts } from '../../texts'

const monthFormat = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

export const formatMonth = (date: string) => monthFormat.format(new Date(`${date}T00:00:00Z`))

export function formatPeriod({
  kind,
  startedOn,
  endedOn,
}: Pick<PathStep, 'kind' | 'startedOn' | 'endedOn'>) {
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
