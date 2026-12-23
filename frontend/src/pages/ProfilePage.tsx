import { useId } from 'react'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { AvailabilitySection } from '#components/profile/AvailabilitySection'
import { LinksSection } from '#components/profile/LinksSection'
import { ProfileSection } from '#components/profile/ProfileSection'
import { Button } from '#components/ui/button'
import { usePageTitle } from '#hooks/usePageTitle'
import { useProfile } from '#hooks/useProfile'
import { usePortfolio } from '../portfolio/usePortfolio'
import { texts } from '../texts'

export function ProfilePage() {
  const { portfolio } = usePortfolio()
  const { state, retry } = useProfile()
  const noticeId = useId()
  const published = portfolio?.status === 'published'
  const saveDescribedBy = published ? noticeId : undefined
  usePageTitle(texts.profile.title)

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-semibold">{texts.profile.title}</h1>
      <p className="text-muted-foreground">{texts.profile.intro}</p>
      {published && (
        <p id={noticeId} className="rounded-lg border border-primary bg-muted p-3 text-sm">
          {texts.profile.published} <span className="break-all">{portfolio.url}</span>
        </p>
      )}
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
      {state.status === 'ready' && (
        <>
          <ProfileSection profile={state.profile} saveDescribedBy={saveDescribedBy} />
          <AvailabilitySection profile={state.profile} saveDescribedBy={saveDescribedBy} />
          <LinksSection profile={state.profile} saveDescribedBy={saveDescribedBy} />
        </>
      )}
    </div>
  )
}
