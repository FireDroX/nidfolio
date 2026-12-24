import { useEffect, useId, useState } from 'react'
import { asApiError, type ApiError } from '#api/client'
import type { Portfolio } from '#api/portfolio'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { AppearanceSection } from '#components/appearance/AppearanceSection'
import { PreviewSection } from '#components/appearance/PreviewSection'
import { PublicationSection } from '#components/appearance/PublicationSection'
import { PublishedNotice } from '#components/PublishedNotice'
import { Button } from '#components/ui/button'
import { useAppearanceForm } from '#hooks/useAppearanceForm'
import { usePageTitle } from '#hooks/usePageTitle'
import { usePortfolio } from '../portfolio/usePortfolio'
import { texts } from '../texts'

type State = { status: 'loading' } | { status: 'ready' } | { status: 'error'; error: ApiError }

function Workspace({ portfolio }: { portfolio: Portfolio }) {
  const appearance = useAppearanceForm(portfolio)
  const noticeId = useId()
  const saveDescribedBy = portfolio.status === 'published' ? noticeId : undefined

  return (
    <>
      <PublishedNotice id={noticeId} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2 xl:items-start">
        <div className="flex min-w-0 flex-col gap-6">
          <PublicationSection unsaved={appearance.form.dirty} />
          <AppearanceSection
            {...appearance}
            savedTemplate={portfolio.template}
            saveDescribedBy={saveDescribedBy}
          />
        </div>
        <div className="min-w-0 xl:sticky xl:top-4 xl:max-h-[calc(100svh-2rem)] xl:overflow-y-auto">
          <PreviewSection
            settings={appearance.form.draft}
            suspended={portfolio.status === 'suspended'}
          />
        </div>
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
      <h1 className="text-2xl font-semibold">{texts.appearance.title}</h1>
      {state.status === 'loading' && (
        <p role="status" className="text-muted-foreground">
          {texts.common.loading}
        </p>
      )}
      {state.status === 'error' && (
        <>
          <ApiErrorMessage error={state.error} />
          <Button variant="outline" className="h-10 self-start" onClick={retry}>
            {texts.common.retry}
          </Button>
        </>
      )}
      {state.status === 'ready' && portfolio && <Workspace portfolio={portfolio} />}
    </div>
  )
}
