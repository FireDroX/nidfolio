import { useEffect, useId, useState } from 'react'
import { asApiError, type ApiError } from '#api/client'
import type { Portfolio } from '#api/portfolio'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { AppearanceSection } from '#components/appearance/AppearanceSection'
import { PublicationSection } from '#components/appearance/PublicationSection'
import { SitePreview } from '#components/preview/SitePreview'
import { PublishedNotice } from '#components/PublishedNotice'
import { Button } from '#components/ui/button'
import { useAppearanceForm } from '#hooks/useAppearanceForm'
import { usePageTitle } from '#hooks/usePageTitle'
import { useNarrow } from '#hooks/useViewport'
import { usePortfolio } from '../portfolio/usePortfolio'
import { texts } from '../texts'

type State = { status: 'loading' } | { status: 'ready' } | { status: 'error'; error: ApiError }

function Workspace({ portfolio }: { portfolio: Portfolio }) {
  const appearance = useAppearanceForm(portfolio)
  const noticeId = useId()
  const saveDescribedBy = portfolio.status === 'published' ? noticeId : undefined
  const narrow = useNarrow()
  const preview = <SitePreview collapsible settings={appearance.form.draft} follows="unsaved" />

  return (
    <>
      <PublishedNotice id={noticeId} />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start lg:gap-10">
        {narrow && preview}
        <div className="flex min-w-0 flex-col gap-9">
          <PublicationSection unsaved={appearance.form.dirty} />
          <AppearanceSection
            {...appearance}
            savedTemplate={portfolio.template}
            saveDescribedBy={saveDescribedBy}
          />
        </div>
        {!narrow && (
          <div className="min-w-0 lg:sticky lg:top-4 lg:-mx-4 lg:max-h-[calc(100svh-2rem)] lg:overflow-y-auto lg:px-4">
            {preview}
          </div>
        )}
      </div>
    </>
  )
}

export function AppearancePage() {
  const { portfolio, reload } = usePortfolio()
  const [state, setState] = useState<State>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  usePageTitle(texts.appearance.title)

  useEffect(() => {
    let active = true
    reload().then(
      () => active && setState({ status: 'ready' }),
      (error: unknown) => active && setState({ status: 'error', error: asApiError(error) }),
    )
    return () => {
      active = false
    }
  }, [attempt, reload])

  const retry = () => {
    setState({ status: 'loading' })
    setAttempt((previous) => previous + 1)
  }

  return (
    <div className="flex max-w-7xl flex-col gap-6">
      <h1>{texts.appearance.title}</h1>
      {state.status === 'loading' && (
        <p role="status" className="text-muted-foreground">
          {texts.common.loading}
        </p>
      )}
      {state.status === 'error' && (
        <>
          <ApiErrorMessage error={state.error} />
          <Button variant="outline" className="self-start" onClick={retry}>
            {texts.common.retry}
          </Button>
        </>
      )}
      {state.status === 'ready' && portfolio && <Workspace portfolio={portfolio} />}
    </div>
  )
}
