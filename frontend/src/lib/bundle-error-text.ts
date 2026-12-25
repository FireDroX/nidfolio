import { UnreadableFileError, type ApiError } from '#api/client'
import { apiErrorText } from '#lib/api-error-text'
import { githubReasonText } from '#lib/github-reason-text'
import { texts } from '../texts'

type Refusals = typeof texts.projects.bundle.refusals

const isRefusal = (code: string): code is keyof Refusals =>
  Object.hasOwn(texts.projects.bundle.refusals, code)

type FolderRefusals = typeof texts.projects.bundle.folderRefusals

const isFolderRefusal = (code: string): code is keyof FolderRefusals =>
  Object.hasOwn(texts.projects.bundle.folderRefusals, code)

export function bundleErrorText(error: ApiError, fromRepository = false) {
  if (error instanceof UnreadableFileError) {
    return texts.projects.bundle.unreadable
  }
  const { code, file, reason } = error
  if (fromRepository && code) {
    if (isFolderRefusal(code)) {
      return texts.projects.bundle.folderRefusals[code]()
    }
    if (file) {
      return texts.projects.bundle.folderFile(file)
    }
  }
  return code && isRefusal(code)
    ? texts.projects.bundle.refusals[code](file)
    : (githubReasonText(reason) ?? apiErrorText(error))
}

export function isInterrupted({ kind, status, code, reason }: ApiError) {
  if (githubReasonText(reason) !== undefined) {
    return false
  }
  return kind === 'network' || (status !== undefined && status >= 500 && code !== 'upload_expired')
}
