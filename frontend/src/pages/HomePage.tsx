import { ViewsSection } from '#components/home/ViewsSection'
import { usePageTitle } from '#hooks/usePageTitle'
import { usePortfolio } from '../portfolio/usePortfolio'
import { texts } from '../texts'

export function HomePage() {
  const { portfolio } = usePortfolio()
  usePageTitle(texts.home.title)

  return (
    <div className="flex max-w-prose flex-col gap-2">
      <h1 className="text-2xl font-semibold">{texts.home.heading}</h1>
      <p className="text-muted-foreground">{texts.home.intro}</p>
      {portfolio?.status === 'draft' && (
        <p className="break-words">
          {texts.home.draft} <span className="break-all">{portfolio.url}</span>
        </p>
      )}
      {portfolio && <ViewsSection portfolio={portfolio} />}
    </div>
  )
}
