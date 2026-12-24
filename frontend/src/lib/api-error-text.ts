import type { ApiError } from '#api/client'
import { texts } from '../texts'

export function apiErrorText(error: ApiError) {
  return error.kind === 'rateLimited'
    ? texts.apiErrors.rateLimited(error.retryAfterSeconds)
    : texts.apiErrors[error.kind]
}
