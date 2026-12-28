import { useNavigate } from 'react-router'
import { Alert } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import { usePageTitle } from '#hooks/usePageTitle'
import { texts } from '../texts'

export function CrashPage() {
  const navigate = useNavigate()
  usePageTitle(texts.crash.title)

  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col justify-center gap-4 p-6">
      <h1>{texts.crash.title}</h1>
      <Alert variant="destructive">{texts.crash.message}</Alert>
      <Button variant="mark" onClick={() => navigate(0)}>
        {texts.crash.reload}
      </Button>
    </main>
  )
}
