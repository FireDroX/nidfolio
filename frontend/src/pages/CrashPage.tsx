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
      <h1 className="text-2xl font-semibold">{texts.crash.title}</h1>
      <Alert variant="destructive">{texts.crash.message}</Alert>
      <Button className="h-10" onClick={() => navigate(0)}>
        {texts.crash.reload}
      </Button>
    </main>
  )
}
