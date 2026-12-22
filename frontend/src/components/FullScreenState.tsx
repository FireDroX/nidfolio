import type { ApiError } from '#api/client'
import { SessionError } from '#components/SessionError'
import { texts } from '../texts'

export function FullScreenState({ error, onRetry }: { error?: ApiError; onRetry: () => void }) {
  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col justify-center gap-4 p-6">
      {error ? (
        <SessionError error={error} onRetry={onRetry} />
      ) : (
        <p role="status" className="text-muted-foreground">
          {texts.common.loading}
        </p>
      )}
    </main>
  )
}
