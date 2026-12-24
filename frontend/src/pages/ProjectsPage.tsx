import { useId } from 'react'
import {
  createProject,
  getProjectQuota,
  listProjects,
  removeProject,
  reorderProjects,
  updateProject,
} from '#api/projects'
import { CollectionList } from '#components/form/CollectionList'
import { ProjectForm } from '#components/projects/ProjectForm'
import { ProjectSummary } from '#components/projects/ProjectSummary'
import { PublishedNotice } from '#components/PublishedNotice'
import { useCollection } from '#hooks/useCollection'
import { usePageTitle } from '#hooks/usePageTitle'
import { usePortfolio } from '../portfolio/usePortfolio'
import { texts } from '../texts'

const PROJECTS = {
  list: listProjects,
  create: createProject,
  update: updateProject,
  remove: removeProject,
  reorder: reorderProjects,
  max: getProjectQuota,
  orderField: 'projects',
}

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
  const collection = useCollection(PROJECTS)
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
      <CollectionList
        collection={collection}
        labels={{
          add: labels.add,
          max: quotaText(collection.items.length, collection.max),
          empty: labels.empty,
          example: labels.example,
        }}
        itemName={(project) => project.name}
        renderSummary={(project) => <ProjectSummary project={project} collection={collection} />}
        renderForm={(props) => (
          <ProjectForm
            {...props}
            collection={collection}
            portfolioUrl={portfolio?.url ?? ''}
            defaultLocale={defaultLocale}
            saveDescribedBy={saveDescribedBy}
          />
        )}
      />
    </div>
  )
}
