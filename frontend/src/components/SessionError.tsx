import type { ApiError } from '#api/client'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { Button } from '#components/ui/button'
import { texts } from '../texts'

export function SessionError({ error, onRetry }: { error: ApiError; onRetry: () => void }) {
  return (
    <>
      <ApiErrorMessage error={error} />
      <Button variant="outline" onClick={onRetry}>
        {texts.common.retry}
      </Button>
    </>
  )
}
