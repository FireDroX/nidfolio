import { usePageTitle } from '#hooks/usePageTitle'
import { texts } from '../texts'

export function HomePage() {
  usePageTitle(texts.home.title)

  return (
    <div className="flex max-w-prose flex-col gap-2">
      <h1 className="text-2xl font-semibold">{texts.home.heading}</h1>
      <p className="text-muted-foreground">{texts.home.intro}</p>
    </div>
  )
}
