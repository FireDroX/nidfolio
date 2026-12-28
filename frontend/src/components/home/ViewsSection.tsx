import { useId, useRef } from 'react'
import type { Portfolio } from '#api/portfolio'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { Button } from '#components/ui/button'
import { useRecentViews } from '#hooks/useRecentViews'
import { texts } from '../../texts'

const NUMBER_FORMAT = new Intl.NumberFormat('fr-FR')

interface ViewsSectionProps {
  portfolio: Portfolio
  onlyWithTotal?: boolean
}

export function ViewsSection({ portfolio, onlyWithTotal = false }: ViewsSectionProps) {
  const { state, retry } = useRecentViews()
  const heading = useRef<HTMLHeadingElement>(null)
  const headingId = useId()
  const labels = texts.home.views
  const { status } = portfolio

  const retryFromButton = () => {
    heading.current?.focus()
    retry()
  }

  if (onlyWithTotal && !(state.status === 'ready' && state.views.total > 0)) {
    return null
  }

  return (
    <section aria-labelledby={headingId} className="mt-9 flex min-w-0 flex-col gap-2 border-t pt-5">
      <h2 ref={heading} id={headingId} tabIndex={-1}>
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
          <Button type="button" className="self-start" onClick={retryFromButton}>
            {texts.common.retry}
          </Button>
        </>
      )}
      {state.status === 'ready' && (
        <>
          {state.views.total > 0 && (
            <p className="flex flex-wrap items-baseline gap-x-3">
              <span className="font-display text-[3.5rem] leading-none font-bold">
                {NUMBER_FORMAT.format(state.views.total)}
              </span>{' '}
              <span>{labels.counted(state.views.total, state.views.days)}</span>
            </p>
          )}
          {status !== 'published' && <p>{labels[status]}</p>}
          {status === 'published' && state.views.total === 0 && (
            <p>{labels.none(state.views.days)}</p>
          )}
          {state.views.total > 0 && <p className="text-xs text-muted-foreground">{labels.note}</p>}
        </>
      )}
    </section>
  )
}
