import { useId } from 'react'
import {
  createPathStep,
  listPathSteps,
  PATH_STEPS_MAX,
  removePathStep,
  reorderPathSteps,
  updatePathStep,
} from '#api/path-steps'
import { ContentPage } from '#components/ContentPage'
import { CollectionList } from '#components/form/CollectionList'
import { NextStep } from '#components/NextStep'
import { PathStepForm } from '#components/path/PathStepForm'
import { PathStepSummary } from '#components/path/PathStepSummary'
import { stepTitle } from '#components/path/step-title'
import { useCollection } from '#hooks/useCollection'
import { usePageTitle } from '#hooks/usePageTitle'
import { aboutPreviewPage } from '#lib/about-page'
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
    <ContentPage
      title={labels.title}
      intro={labels.intro}
      noticeId={noticeId}
      previewPage={aboutPreviewPage(portfolio)}
      revision={collection.revision}
    >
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
        afterFirst={<NextStep />}
      />
    </ContentPage>
  )
}
