import { useEffect, useRef, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import { Moment } from '#components/admin/Moment'
import { CvReview } from '#components/cv-import/CvReview'
import { PreviousVersion } from '#components/cv-import/PreviousVersion'
import { Alert, alertVariants } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import { useCvReview, type CvReviewContent } from '#hooks/useCvReview'
import { usePageTitle } from '#hooks/usePageTitle'
import { apiErrorText } from '#lib/api-error-text'
import { texts } from '../texts'

const labels = texts.cvImport.review

const LINK = 'flex min-h-11 items-center self-start text-primary underline underline-offset-4'

type Outcome = keyof typeof labels.outcomes

function NoProposal({ review: { pending, previousVersion } }: { review: CvReviewContent }) {
  if (pending.expiresAt) {
    return (
      <>
        <p>
          {labels.expired} <Moment date={pending.expiresAt} />.
        </p>
        <Button asChild variant="outline" className="self-start">
          <Link to="/">{labels.importAgain}</Link>
        </Button>
      </>
    )
  }
  return previousVersion ? (
    <p>
      {labels.applied} <Moment date={previousVersion.appliedAt} />.
    </p>
  ) : (
    <p>{labels.nothingToReview}</p>
  )
}

interface ReviewProps {
  review: CvReviewContent
  onSettled: (outcome: Outcome) => void
}

function Review({ review, onSettled }: ReviewProps) {
  const { pending, previousVersion, current } = review
  return (
    <>
      {pending.proposal && pending.expiresAt ? (
        <CvReview
          proposal={pending.proposal}
          expiresAt={pending.expiresAt}
          current={current}
          onApplied={() => onSettled('applied')}
          onGone={() => onSettled('proposalGone')}
        />
      ) : (
        <NoProposal review={review} />
      )}
      {previousVersion && (
        <PreviousVersion
          version={previousVersion}
          onRestored={() => onSettled('restored')}
          onGone={() => onSettled('versionGone')}
        />
      )}
    </>
  )
}

export function CvImportPage() {
  const { state, reload } = useCvReview()
  const [outcome, setOutcome] = useState<{ message: string; done: boolean }>()
  const heading = useRef<HTMLHeadingElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  usePageTitle(labels.title)

  useEffect(() => {
    if (outcome) {
      panel.current?.focus()
    }
  }, [outcome])

  const settle = (result: Outcome) => {
    const done = result === 'applied' || result === 'restored'
    setOutcome({ message: labels.outcomes[result], done })
    reload()
  }

  const retry = () => {
    heading.current?.focus()
    reload()
  }

  return (
    <div className="flex max-w-5xl min-w-0 flex-col gap-6">
      <Link to="/" className={`${LINK} gap-2`}>
        <ArrowLeft aria-hidden className="size-4.5" />
        {labels.back}
      </Link>
      <h1 ref={heading} tabIndex={-1}>
        {labels.title}
      </h1>
      <p className="text-muted-foreground">{labels.intro}</p>
      {outcome && (
        <div ref={panel} tabIndex={-1} className={alertVariants()}>
          <p className="font-semibold">{outcome.message}</p>
          {outcome.done && (
            <Link to="/" className={LINK}>
              {labels.seeHome}
            </Link>
          )}
        </div>
      )}
      {state.status === 'loading' && (
        <p role="status" className="text-muted-foreground">
          {labels.loading}
        </p>
      )}
      {state.status === 'error' && (
        <>
          <Alert variant="destructive">{apiErrorText(state.error)}</Alert>
          <Button type="button" className="self-start" onClick={retry}>
            {texts.common.retry}
          </Button>
        </>
      )}
      {state.status === 'ready' && <Review review={state.review} onSettled={settle} />}
    </div>
  )
}
