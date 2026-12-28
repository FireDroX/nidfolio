import type { ReactNode } from 'react'
import type { ApiError } from '#api/client'
import { SessionError } from '#components/SessionError'
import { StandalonePage } from '#components/StandalonePage'
import { texts } from '../texts'

export function FullScreenState({
  error,
  onRetry,
  children,
}: {
  error?: ApiError
  onRetry: () => void
  children?: ReactNode
}) {
  return (
    <StandalonePage>
      {error ? (
        <>
          <SessionError error={error} onRetry={onRetry} />
          {children}
        </>
      ) : (
        <p role="status" className="text-muted-foreground">
          {texts.common.loading}
        </p>
      )}
    </StandalonePage>
  )
}
