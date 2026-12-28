import type { ApiError } from '#api/client'
import { Alert } from '#components/ui/alert'
import { apiErrorText } from '#lib/api-error-text'

export function ApiErrorMessage({ error, prefix }: { error: ApiError; prefix?: string }) {
  const message = apiErrorText(error)
  return <Alert variant="destructive">{prefix ? `${prefix} ${message}` : message}</Alert>
}
