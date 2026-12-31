import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import { AdminRoleLostError, getAiUsage, type AiUsage } from '#api/admin'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { Button } from '#components/ui/button'
import { useAdminTotals } from '#hooks/useAdminTotals'
import { useSession } from '#session/useSession'
import { texts } from '../../texts'

const NUMBER_FORMAT = new Intl.NumberFormat('fr-FR')

export function AiUsageSection({
  previousHeading,
}: {
  previousHeading: RefObject<HTMLHeadingElement | null>
}) {
  const { state, retry } = useAdminTotals(getAiUsage)
  const [retried, setRetried] = useState(false)
  const { recheck } = useSession()
  const heading = useRef<HTMLHeadingElement>(null)
  const headingId = useId()
  const labels = texts.admin.aiUsage
  const withdrawn = state.status === 'error' && state.error instanceof AdminRoleLostError
  const unconfigured = state.status === 'ready' && state.data.usage === null

  useEffect(() => {
    if (withdrawn) {
      recheck()
    }
  }, [withdrawn, recheck])

  useEffect(() => {
    if (unconfigured && retried && document.activeElement === document.body) {
      previousHeading.current?.focus()
    }
  }, [unconfigured, retried, previousHeading])

  const retryFromButton = () => {
    heading.current?.focus()
    setRetried(true)
    retry()
  }

  if ((state.status === 'loading' && !retried) || unconfigured) {
    return null
  }

  return (
    <section
      aria-labelledby={headingId}
      className="mt-9 flex max-w-3xl min-w-0 flex-col gap-3 border-t pt-5"
    >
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
          <Button
            type="button"
            variant="outline"
            className="self-start"
            onClick={retryFromButton}
          >
            {texts.common.retry}
          </Button>
        </>
      )}
      {state.status === 'ready' && state.data.usage && <Figures usage={state.data.usage} />}
    </section>
  )
}

function Figures({ usage }: { usage: AiUsage }) {
  const labels = texts.admin.aiUsage

  return (
    <>
      <p>
        {labels.imports(
          NUMBER_FORMAT.format(usage.imports),
          NUMBER_FORMAT.format(usage.maxImports),
        )}
      </p>
      <p>
        {labels.neurons(
          NUMBER_FORMAT.format(usage.neurons),
          NUMBER_FORMAT.format(usage.maxNeurons),
        )}
      </p>
      <p className="text-sm text-muted-foreground">{labels.note}</p>
    </>
  )
}
