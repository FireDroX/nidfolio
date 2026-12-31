import { useEffect, useRef } from 'react'
import { CvImport } from '#components/home/CvImport'
import { Guide } from '#components/home/Guide'
import { Online } from '#components/home/Online'
import { Suspended } from '#components/home/Suspended'
import { ViewsSection } from '#components/home/ViewsSection'
import { SitePreview } from '#components/preview/SitePreview'
import { usePageTitle } from '#hooks/usePageTitle'
import { usePortfolio } from '../portfolio/usePortfolio'
import { texts } from '../texts'

export function HomePage() {
  const { portfolio } = usePortfolio()
  const status = portfolio?.status
  const heading = useRef<HTMLHeadingElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const previousStatus = useRef(status)
  usePageTitle(texts.home.title)

  useEffect(() => {
    if (previousStatus.current !== status) {
      previousStatus.current = status
      title.current?.focus()
    }
  }, [status])

  if (!portfolio) {
    return null
  }
  const suspended = status === 'suspended'

  return (
    <div>
      <h1 ref={heading} tabIndex={-1} className="sr-only">
        {texts.home.heading}
      </h1>
      <div
        className={
          suspended
            ? 'max-w-prose'
            : 'grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start lg:gap-10'
        }
      >
        <div className="min-w-0">
          {status === 'draft' && (
            <>
              <Guide
                portfolio={portfolio}
                titleRef={title}
                onRetry={() => heading.current?.focus()}
              />
              <p className="mt-2 text-sm text-muted-foreground">
                {texts.home.futureAddress}{' '}
                <span className="break-all">{portfolio.url}</span>
              </p>
              <ViewsSection
                portfolio={portfolio}
                onlyWithTotal={portfolio.firstPublishedAt === null}
              />
            </>
          )}
          {status === 'published' && <Online portfolio={portfolio} titleRef={title} />}
          {suspended && <Suspended portfolio={portfolio} titleRef={title} />}
          {!suspended && <CvImport />}
        </div>
        {!suspended && (
          <div className="min-w-0 lg:sticky lg:top-6">
            <SitePreview />
          </div>
        )}
      </div>
    </div>
  )
}
