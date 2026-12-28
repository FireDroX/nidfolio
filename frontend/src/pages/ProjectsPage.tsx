import { useId, useRef } from 'react'
import { Download } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { CollectionList } from '#components/form/CollectionList'
import { SitePreview } from '#components/preview/SitePreview'
import { ImportOutcomes } from '#components/projects/ImportOutcomes'
import { ProjectForm } from '#components/projects/ProjectForm'
import { ProjectSummary } from '#components/projects/ProjectSummary'
import { PublishedNotice } from '#components/PublishedNotice'
import { Alert } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import type { ImportOutcome } from '#hooks/useGithubImport'
import { usePageTitle } from '#hooks/usePageTitle'
import { useProjectBundles } from '#hooks/useProjectBundles'
import { NARROW_BELOW, useViewport } from '#hooks/useViewport'
import { formatBytes } from '#lib/format-bytes'
import { usePortfolio } from '../portfolio/usePortfolio'
import { texts } from '../texts'

function quotaText(count: number, max: number | null) {
  const labels = texts.projects
  if (max === null) {
    return labels.count(count)
  }
  const quota = labels.quota(count, max)
  return count >= max ? labels.full(quota) : `${quota}.`
}

export function ProjectsPage() {
  const { portfolio } = usePortfolio()
  const bundles = useProjectBundles()
  const { collection, quota } = bundles
  const storageLine = useRef<HTMLParagraphElement>(null)
  const noticeId = useId()
  const importHeadingId = useId()
  const location = useLocation()
  const imported = (location.state as { imported?: ImportOutcome[] } | null)?.imported
  const defaultLocale = portfolio?.defaultLocale === 'en' ? 'en' : 'fr'
  const saveDescribedBy = portfolio?.status === 'published' ? noticeId : undefined
  const narrow = useViewport(() => window.innerWidth < NARROW_BELOW)
  const labels = texts.projects
  usePageTitle(labels.title)

  const preview = (
    <SitePreview
      collapsible
      defaultDevice="mobile"
      revision={collection.revision}
      page={portfolio?.config.pages?.projects === false ? '' : '/projects'}
    />
  )

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,6fr)_minmax(0,4fr)] lg:items-start lg:gap-10">
      <div className="flex min-w-0 flex-col gap-6">
        <h1>{labels.title}</h1>
        <p className="text-muted-foreground">{labels.intro}</p>
        <PublishedNotice id={noticeId} />
        {narrow && preview}
        <div className="flex flex-col items-start gap-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button asChild variant="outline">
              <Link to="/projects/import">
                <Download aria-hidden />
                {texts.githubImport.title}
              </Link>
            </Button>
            {quota && collection.state.status === 'ready' && (
              <p ref={storageLine} tabIndex={-1} className="text-sm text-muted-foreground">
                {labels.storage(
                  formatBytes(quota.usedStorageBytes, 1024),
                  formatBytes(quota.maxStorageBytes, 1024),
                )}
              </p>
            )}
          </div>
          {quota && collection.state.status === 'ready' && bundles.quotaStale && (
            <>
              <Alert variant="destructive">{labels.storageStale}</Alert>
              <Button
                variant="outline"
                onClick={() => {
                  storageLine.current?.focus()
                  bundles.refreshQuota()
                }}
              >
                {texts.common.retry}
              </Button>
            </>
          )}
        </div>
        {imported && (
          <section
            aria-labelledby={importHeadingId}
            className="flex flex-col gap-1.5 rounded-md bg-card px-3.5 py-3 text-sm"
          >
            <h2 id={importHeadingId} className="text-base">
              {texts.githubImport.result}
            </h2>
            <ImportOutcomes outcomes={imported} />
          </section>
        )}
        <CollectionList
          collection={collection}
          labels={{
            add: labels.add,
            max: quotaText(collection.items.length, collection.max),
            empty: labels.empty,
            example: labels.example,
          }}
          itemName={(project) => project.name}
          renderSummary={(project) => <ProjectSummary project={project} bundles={bundles} />}
          renderForm={(props) => (
            <ProjectForm
              {...props}
              bundles={bundles}
              portfolioUrl={portfolio?.url ?? ''}
              defaultLocale={defaultLocale}
              saveDescribedBy={saveDescribedBy}
            />
          )}
        />
      </div>
      {!narrow && <div className="min-w-0 lg:sticky lg:top-6">{preview}</div>}
    </div>
  )
}
