import { CV_MAX_BYTES } from '#api/cv-imports'
import { texts } from '../texts'

const PDF_SIGNATURE = '%PDF-'

export async function cvFileError(file: File) {
  const labels = texts.cvImport
  if (file.size === 0) {
    return labels.empty
  }
  if (file.size > CV_MAX_BYTES) {
    return labels.refusals.cv_too_large()
  }
  const start = await file
    .slice(0, PDF_SIGNATURE.length)
    .text()
    .catch(() => '')
  return start === PDF_SIGNATURE ? undefined : labels.notPdf
}
