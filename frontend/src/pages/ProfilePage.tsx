import { useId, useState } from 'react'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { ContentPage } from '#components/ContentPage'
import { AvailabilitySection } from '#components/profile/AvailabilitySection'
import { AvatarSection } from '#components/profile/AvatarSection'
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
  const [revision, setRevision] = useState(0)
  const saveDescribedBy = portfolio?.status === 'published' ? noticeId : undefined
  const onSaved = () => setRevision((previous) => previous + 1)
  usePageTitle(texts.profile.title)

  return (
    <ContentPage
      title={texts.profile.title}
      intro={texts.profile.intro}
      noticeId={noticeId}
      revision={revision}
    >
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
      {state.status === 'ready' && (
        <div className="flex flex-col gap-9">
          <AvatarSection
            profile={state.profile}
            saveDescribedBy={saveDescribedBy}
            onSaved={onSaved}
          />
          <ProfileSection
            profile={state.profile}
            saveDescribedBy={saveDescribedBy}
            onSaved={onSaved}
          />
          <AvailabilitySection
            profile={state.profile}
            saveDescribedBy={saveDescribedBy}
            onSaved={onSaved}
          />
          <LinksSection
            profile={state.profile}
            saveDescribedBy={saveDescribedBy}
            onSaved={onSaved}
          />
        </div>
      )}
    </ContentPage>
  )
}
