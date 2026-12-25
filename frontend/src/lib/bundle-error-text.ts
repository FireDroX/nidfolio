import { UnreadableFileError, type ApiError } from '#api/client'
import { apiErrorText } from '#lib/api-error-text'
import { texts } from '../texts'

type Refusals = typeof texts.projects.bundle.refusals

const isRefusal = (code: string): code is keyof Refusals =>
  Object.hasOwn(texts.projects.bundle.refusals, code)

export function bundleErrorText(error: ApiError) {
  if (error instanceof UnreadableFileError) {
    return texts.projects.bundle.unreadable
  }
  const { code, file } = error
  return code && isRefusal(code)
    ? texts.projects.bundle.refusals[code](file)
    : apiErrorText(error)
}

export function isInterrupted({ kind, status, code }: ApiError) {
  return kind === 'network' || (status !== undefined && status >= 500 && code !== 'upload_expired')
}
