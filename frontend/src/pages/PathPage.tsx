import { useId } from 'react'
import {
  createPathStep,
  listPathSteps,
  PATH_STEPS_MAX,
  removePathStep,
  reorderPathSteps,
  updatePathStep,
} from '#api/path-steps'
import { CollectionList } from '#components/form/CollectionList'
import { PathStepForm } from '#components/path/PathStepForm'
import { PathStepSummary } from '#components/path/PathStepSummary'
import { stepTitle } from '#components/path/step-title'
import { PublishedNotice } from '#components/PublishedNotice'
import { useCollection } from '#hooks/useCollection'
import { usePageTitle } from '#hooks/usePageTitle'
import { usePortfolio } from '../portfolio/usePortfolio'
import { texts } from '../texts'

const PATH_STEPS = {
  list: listPathSteps,
  create: createPathStep,
  update: updatePathStep,
  remove: removePathStep,
  reorder: reorderPathSteps,
  max: PATH_STEPS_MAX,
  orderField: 'pathSteps',
}

export function PathPage() {
  const { portfolio } = usePortfolio()
  const collection = useCollection(PATH_STEPS)
  const noticeId = useId()
  const defaultLocale = portfolio?.defaultLocale === 'en' ? 'en' : 'fr'
  const saveDescribedBy = portfolio?.status === 'published' ? noticeId : undefined
  const labels = texts.path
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
          max: labels.max(PATH_STEPS_MAX),
          empty: labels.empty,
          example: labels.example,
        }}
        itemName={(step) => stepTitle(step, defaultLocale)}
        renderSummary={(step) => <PathStepSummary step={step} locale={defaultLocale} />}
        renderForm={(props) => (
          <PathStepForm
            {...props}
            collection={collection}
            defaultLocale={defaultLocale}
            saveDescribedBy={saveDescribedBy}
          />
        )}
      />
    </div>
  )
}
