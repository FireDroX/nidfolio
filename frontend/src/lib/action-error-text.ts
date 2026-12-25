import type { ApiError } from '#api/client'
import { apiErrorText } from '#lib/api-error-text'
import { texts } from '../texts'

export function actionErrorText(error: ApiError) {
  return error.kind === 'network'
    ? `${apiErrorText(error)} ${texts.admin.retrySafe}`
    : apiErrorText(error)
}
