import { useEffect, useState } from 'react'
import { getHealth } from '#api/health'
import { Badge } from '#components/ui/badge'
import { Button } from '#components/ui/button'

type Status = 'loading' | 'ok' | 'error'

const LABELS: Record<Status, string> = {
  loading: 'Vérification…',
  ok: 'API joignable',
  error: 'API injoignable',
}

export function HealthPage() {
  const [status, setStatus] = useState<Status>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getHealth(controller.signal)
      .then(() => setStatus('ok'))
      .catch(() => {
        if (!controller.signal.aborted) {
          setStatus('error')
        }
      })
    return () => controller.abort()
  }, [attempt])

  const retry = () => {
    setStatus('loading')
    setAttempt((current) => current + 1)
  }

  return (
    <main className="mx-auto flex min-h-svh max-w-md flex-col items-start justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold">{import.meta.env.VITE_APP_NAME}</h1>
      <p className="text-muted-foreground">Le dashboard arrivera avec la bêta.</p>
      <p role="status">
        <Badge variant={status === 'error' ? 'destructive' : 'secondary'}>{LABELS[status]}</Badge>
      </p>
      <Button variant="outline" onClick={retry} disabled={status === 'loading'}>
        Vérifier à nouveau
      </Button>
    </main>
  )
}
