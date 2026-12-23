import { usePortfolio } from '../portfolio/usePortfolio'
import { texts } from '../texts'

export function PublishedNotice({ id }: { id: string }) {
  const { portfolio } = usePortfolio()
  if (portfolio?.status !== 'published') {
    return null
  }
  return (
    <p id={id} className="rounded-lg border border-primary bg-muted p-3 text-sm">
      {texts.profile.published} <span className="break-all">{portfolio.url}</span>
    </p>
  )
}
