import type { Ref } from 'react'
import { Link } from 'react-router'
import type { Portfolio } from '#api/portfolio'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { HomeTitle } from '#components/home/HomeTitle'
import { StepList } from '#components/home/StepList'
import { PublicationErrors } from '#components/publication/PublicationErrors'
import { Button } from '#components/ui/button'
import { useContentCounts } from '#hooks/useContentCounts'
import { usePublication } from '#hooks/usePublication'
import { DEFAULT_HEADLINE, guideSteps, hasOwnHeadline, isToDo } from '#lib/guide-steps'
import { texts } from '../../texts'

interface GuideProps {
  portfolio: Portfolio
  titleRef: Ref<HTMLHeadingElement>
  onRetry: () => void
}

export function Guide({ portfolio, titleRef, onRetry }: GuideProps) {
  const { state, retry } = useContentCounts()
  const { action, failure, missing, publish } = usePublication()
  const labels = texts.home

  if (state.status === 'loading') {
    return (
      <p role="status" className="text-muted-foreground">
        {texts.common.loading}
      </p>
    )
  }

  if (state.status === 'error') {
    return (
      <div className="flex flex-col items-start gap-3">
        <ApiErrorMessage error={state.error} />
        <Button
          type="button"
          onClick={() => {
            onRetry()
            retry()
          }}
        >
          {texts.common.retry}
        </Button>
      </div>
    )
  }

  const steps = guideSteps(portfolio, state.counts)
  const next = steps.find(isToDo)!
  const current = labels.next[next.key]
  const publishing = action === 'publishing'

  return (
    <div>
      <HomeTitle ref={titleRef}>{current.heading}</HomeTitle>
      <p className="mt-3 max-w-[46ch] text-muted-foreground">{current.why(DEFAULT_HEADLINE)}</p>
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        {next.key === 'publication' ? (
          <Button type="button" variant="mark" aria-disabled={publishing} onClick={publish}>
            {current.action}
          </Button>
        ) : (
          <>
            <Button asChild variant="mark">
              <Link to={next.to}>{current.action}</Link>
            </Button>
            {hasOwnHeadline(portfolio) && (
              <Button type="button" variant="link" aria-disabled={publishing} onClick={publish}>
                {labels.publishNow}
              </Button>
            )}
          </>
        )}
      </div>
      <p role="status" className="mt-2 text-sm text-muted-foreground empty:sr-only">
        {publishing && texts.appearance.publication.publishing}
      </p>
      <div className="mt-3 flex flex-col gap-3 empty:hidden">
        <PublicationErrors missing={missing} failure={failure} />
      </div>
      <StepList steps={steps} next={next} />
      <p className="mt-3 text-sm text-muted-foreground">{labels.required}</p>
    </div>
  )
}
