import { Link } from 'react-router'
import { Button } from '#components/ui/button'
import { useContentCounts } from '#hooks/useContentCounts'
import { guideSteps, isToDo } from '#lib/guide-steps'
import { usePortfolio } from '../portfolio/usePortfolio'
import { texts } from '../texts'

export function NextStep({ highlighted = false }: { highlighted?: boolean }) {
  const { portfolio } = usePortfolio()
  const { state } = useContentCounts()

  if (!portfolio || portfolio.status === 'suspended' || state.status !== 'ready') {
    return null
  }
  const next = guideSteps(portfolio, state.counts).find(isToDo)
  if (!next) {
    return null
  }
  const publication = next.key === 'publication'

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <Button asChild variant={highlighted ? 'mark' : 'outline'}>
        <Link to={publication ? '/' : next.to}>
          {texts.nextStep.next(texts.home.stepNames[next.key])}
        </Link>
      </Button>
      {!publication && (
        <Link to="/" className="inline-flex min-h-11 items-center underline underline-offset-3">
          {texts.nextStep.home}
        </Link>
      )}
    </div>
  )
}
