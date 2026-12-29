import { Copy } from 'lucide-react'
import type { Ref } from 'react'
import type { Portfolio } from '#api/portfolio'
import { HomeTitle } from '#components/home/HomeTitle'
import { Remaining } from '#components/home/Remaining'
import { ViewsSection } from '#components/home/ViewsSection'
import { Button } from '#components/ui/button'
import { useLinkCopy } from '#hooks/useLinkCopy'
import { displayAddress } from '#lib/display-address'
import { texts } from '../../texts'

interface OnlineProps {
  portfolio: Portfolio
  titleRef: Ref<HTMLHeadingElement>
}

export function Online({ portfolio, titleRef }: OnlineProps) {
  const { result, copy } = useLinkCopy()
  const labels = texts.home.online
  const publication = texts.appearance.publication

  return (
    <>
      <HomeTitle ref={titleRef}>{labels.heading}</HomeTitle>
      <p className="mt-4 font-display text-xl font-semibold wrap-anywhere">
        {displayAddress(portfolio.url)}
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        <Button type="button" variant="mark" onClick={() => copy(portfolio.url)}>
          <Copy aria-hidden="true" />
          {publication.copy}
        </Button>
        <Button asChild variant="link">
          <a
            href={portfolio.url}
            target="_blank"
            rel="noreferrer"
            aria-label={texts.legal.newTab(labels.view)}
          >
            {labels.view}
          </a>
        </Button>
      </div>
      <p role="status" className="mt-2 min-h-5 text-sm text-muted-foreground">
        {result && publication[result]}
      </p>
      <Remaining portfolio={portfolio} />
      <ViewsSection portfolio={portfolio} />
    </>
  )
}
