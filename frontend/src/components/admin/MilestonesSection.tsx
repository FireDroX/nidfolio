import { useEffect, useId, useRef } from 'react'
import { AdminRoleLostError, type Milestones } from '#api/admin'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { Button } from '#components/ui/button'
import { useMilestones } from '#hooks/useMilestones'
import { formatDuration } from '#lib/format-duration'
import { useSession } from '#session/useSession'
import { texts } from '../../texts'

const NUMBER_FORMAT = new Intl.NumberFormat('fr-FR')

export function MilestonesSection() {
  const { state, retry } = useMilestones()
  const { recheck } = useSession()
  const heading = useRef<HTMLHeadingElement>(null)
  const headingId = useId()
  const labels = texts.admin.milestones
  const withdrawn = state.status === 'error' && state.error instanceof AdminRoleLostError

  useEffect(() => {
    if (withdrawn) {
      recheck()
    }
  }, [withdrawn, recheck])

  const retryFromButton = () => {
    heading.current?.focus()
    retry()
  }

  return (
    <section
      aria-labelledby={headingId}
      className="mt-4 flex max-w-3xl min-w-0 flex-col gap-3 border-t pt-4"
    >
      <h2 ref={heading} id={headingId} tabIndex={-1} className="text-lg font-semibold">
        {labels.heading}
      </h2>
      {state.status === 'loading' && (
        <p role="status" className="text-muted-foreground">
          {labels.loading}
        </p>
      )}
      {state.status === 'error' && (
        <>
          <ApiErrorMessage error={state.error} />
          <Button
            type="button"
            variant="outline"
            className="h-10 self-start"
            onClick={retryFromButton}
          >
            {texts.common.retry}
          </Button>
        </>
      )}
      {state.status === 'ready' &&
        (state.milestones.accounts === 0 ? (
          <p>{labels.empty}</p>
        ) : (
          <Steps milestones={state.milestones} />
        ))}
    </section>
  )
}

function Steps({ milestones }: { milestones: Milestones }) {
  const labels = texts.admin.milestones
  const { publishedUndated } = milestones
  const steps = [
    { name: labels.accounts, total: milestones.accounts },
    {
      name: labels.published,
      total: milestones.published,
      median: milestones.medianSecondsToPublish,
      note: publishedUndated > 0 ? labels.undated(publishedUndated) : undefined,
    },
    {
      name: labels.linkCopied,
      total: milestones.linkCopied,
      median: milestones.medianSecondsToLinkCopy,
    },
  ]

  return (
    <>
      <dl className="flex flex-col gap-3">
        {steps.map(({ name, total, median, note }) => (
          <div key={name}>
            <dt className="font-medium">{name}</dt>
            <dd>
              <span className="text-2xl font-semibold">{NUMBER_FORMAT.format(total)}</span>{' '}
              {labels.counted(total)}
            </dd>
            {median !== undefined && (
              <dd>{median === null ? labels.noDelay : labels.delay(formatDuration(median))}</dd>
            )}
            {note && <dd className="text-sm text-muted-foreground">{note}</dd>}
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">{labels.note}</p>
    </>
  )
}
