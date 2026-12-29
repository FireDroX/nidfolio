import { useId, useRef } from 'react'
import type { Portfolio } from '#api/portfolio'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { StepList } from '#components/home/StepList'
import { Button } from '#components/ui/button'
import { useContentCounts } from '#hooks/useContentCounts'
import { guideSteps, isToDo } from '#lib/guide-steps'
import { texts } from '../../texts'

export function Remaining({ portfolio }: { portfolio: Portfolio }) {
  const { state, retry } = useContentCounts()
  const heading = useRef<HTMLHeadingElement>(null)
  const headingId = useId()

  if (state.status === 'loading') {
    return null
  }

  const retryFromButton = () => {
    heading.current?.focus()
    retry()
  }
  const steps = state.status === 'ready' ? guideSteps(portfolio, state.counts) : []
  const next = steps.find(isToDo)

  if (state.status === 'ready' && !next) {
    return null
  }

  return (
    <section aria-labelledby={headingId} className="mt-9 flex min-w-0 flex-col gap-2 border-t pt-5">
      <h2 ref={heading} id={headingId} tabIndex={-1}>
        {texts.home.remaining}
      </h2>
      {state.status === 'error' && (
        <div className="flex flex-col items-start gap-3">
          <ApiErrorMessage error={state.error} />
          <Button type="button" onClick={retryFromButton}>
            {texts.common.retry}
          </Button>
        </div>
      )}
      {next && <StepList steps={steps} next={next} className="mt-2" />}
    </section>
  )
}
