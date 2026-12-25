import { useId, useRef } from 'react'
import { CollectionList } from '#components/form/CollectionList'
import { ProjectForm } from '#components/projects/ProjectForm'
import { ProjectSummary } from '#components/projects/ProjectSummary'
import { PublishedNotice } from '#components/PublishedNotice'
import { Alert } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import { usePageTitle } from '#hooks/usePageTitle'
import { useProjectBundles } from '#hooks/useProjectBundles'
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
  const defaultLocale = portfolio?.defaultLocale === 'en' ? 'en' : 'fr'
  const saveDescribedBy = portfolio?.status === 'published' ? noticeId : undefined
  const labels = texts.projects
  usePageTitle(labels.title)

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-semibold">{labels.title}</h1>
      <p className="text-muted-foreground">{labels.intro}</p>
      <PublishedNotice id={noticeId} />
      {quota && collection.state.status === 'ready' && (
        <div className="flex flex-col items-start gap-2 text-sm">
          <p ref={storageLine} tabIndex={-1}>
            {labels.storage(
              formatBytes(quota.usedStorageBytes, 1024),
              formatBytes(quota.maxStorageBytes, 1024),
            )}
          </p>
          {bundles.quotaStale && (
            <>
              <Alert variant="destructive">{labels.storageStale}</Alert>
              <Button
                variant="outline"
                className="h-10"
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
  )
}
