import { useNavigate } from 'react-router'
import { StandalonePage } from '#components/StandalonePage'
import { Alert } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import { usePageTitle } from '#hooks/usePageTitle'
import { texts } from '../texts'

export function CrashPage() {
  const navigate = useNavigate()
  usePageTitle(texts.crash.title)

  return (
    <StandalonePage>
      <h1>{texts.crash.title}</h1>
      <Alert variant="destructive">{texts.crash.message}</Alert>
      <Button variant="mark" onClick={() => navigate(0)}>
        {texts.crash.reload}
      </Button>
    </StandalonePage>
  )
}
