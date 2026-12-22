import type { ApiError } from '#api/client'
import { Alert } from '#components/ui/alert'
import { texts } from '../texts'

export function ApiErrorMessage({ error, prefix }: { error: ApiError; prefix?: string }) {
  const message =
    error.kind === 'rateLimited'
      ? texts.apiErrors.rateLimited(error.retryAfterSeconds)
      : texts.apiErrors[error.kind]
  return <Alert variant="destructive">{prefix ? `${prefix} ${message}` : message}</Alert>
}
