import { Link } from 'react-router'
import { Button } from '#components/ui/button'
import { usePageTitle } from '#hooks/usePageTitle'
import { texts } from '../texts'

export function NotFoundPage() {
  usePageTitle(texts.notFound.title)

  return (
    <div className="flex max-w-prose flex-col items-start gap-4">
      <h1 className="text-2xl font-semibold">{texts.notFound.title}</h1>
      <p className="text-muted-foreground">{texts.notFound.intro}</p>
      <Button asChild variant="outline" className="h-10">
        <Link to="/">{texts.notFound.backHome}</Link>
      </Button>
    </div>
  )
}
