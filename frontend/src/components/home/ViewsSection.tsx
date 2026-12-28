import { useId, useRef } from 'react'
import type { Portfolio } from '#api/portfolio'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { Button } from '#components/ui/button'
import { useRecentViews } from '#hooks/useRecentViews'
import { texts } from '../../texts'

const NUMBER_FORMAT = new Intl.NumberFormat('fr-FR')

export function ViewsSection({ portfolio }: { portfolio: Portfolio }) {
  const { state, retry } = useRecentViews()
  const heading = useRef<HTMLHeadingElement>(null)
  const headingId = useId()
  const labels = texts.home.views
  const { status, url } = portfolio

  const retryFromButton = () => {
    heading.current?.focus()
    retry()
  }

  return (
    <section aria-labelledby={headingId} className="mt-4 flex min-w-0 flex-col gap-3 border-t pt-4">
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
          <Button type="button" className="h-10 self-start" onClick={retryFromButton}>
            {texts.common.retry}
          </Button>
        </>
      )}
      {state.status === 'ready' && (
        <>
          {state.views.total > 0 && (
            <p>
              <span className="text-3xl font-semibold">
                {NUMBER_FORMAT.format(state.views.total)}
              </span>{' '}
              {labels.counted(state.views.total, state.views.days)}
            </p>
          )}
          {status !== 'published' && <p>{labels[status]}</p>}
          {status === 'published' && state.views.total === 0 && (
            <p>
              {labels.none(state.views.days)}{' '}
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="break-all text-primary underline underline-offset-4"
              >
                {url}
              </a>
            </p>
          )}
          {state.views.total > 0 && <p className="text-sm text-muted-foreground">{labels.note}</p>}
        </>
      )}
    </section>
  )
}
