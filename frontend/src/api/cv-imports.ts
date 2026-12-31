import { apiRequest, apiUpload } from './client'
import type { BundleHandlers } from './projects'

export const CV_MAX_BYTES = 5 * 1024 * 1024

export interface CvImportAvailability {
  available: boolean
  model: string | null
}

export interface CvImportResult {
  expiresAt: string
}

const PATH = '/api/cv-imports'

export function getCvImportAvailability(signal?: AbortSignal): Promise<CvImportAvailability> {
  return apiRequest<CvImportAvailability>(PATH, { signal })
}

export function importCv(file: File, handlers: BundleHandlers): Promise<CvImportResult> {
  const form = new FormData()
  form.append('consent', 'true')
  form.append('file', file)
  return apiUpload<CvImportResult>(PATH, { method: 'POST', form, ...handlers })
}
