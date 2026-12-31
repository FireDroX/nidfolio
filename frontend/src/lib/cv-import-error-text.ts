import { UnreadableFileError, type ApiError } from '#api/client'
import { apiErrorText } from '#lib/api-error-text'
import { formatDelay } from '#lib/format-delay'
import { APP_NAME } from '../config'
import { texts } from '../texts'

const GATEWAY_STATUSES = [502, 504, 524]

type Refusals = typeof texts.cvImport.refusals

const isRefusal = (code: string): code is keyof Refusals =>
  Object.hasOwn(texts.cvImport.refusals, code)

export function cvImportErrorText(error: ApiError, fullySent: boolean) {
  const labels = texts.cvImport
  if (error instanceof UnreadableFileError) {
    return texts.projects.bundle.unreadable
  }
  const { kind, status, code, retryAfterSeconds } = error
  if (code === 'cv_import_hourly_limit') {
    return labels.hourlyLimit(
      retryAfterSeconds === undefined ? undefined : formatDelay(retryAfterSeconds, 'seconde'),
    )
  }
  if (code && isRefusal(code)) {
    return labels.refusals[code](APP_NAME)
  }
  const interrupted =
    kind === 'network' || (status !== undefined && GATEWAY_STATUSES.includes(status))
  return fullySent && interrupted ? labels.interrupted : apiErrorText(error)
}
