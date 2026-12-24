import { formatBytes } from '#lib/format-bytes'
import { texts } from '../texts'

const ZIP_SIGNATURES = ['PK\u0003\u0004', 'PK\u0005\u0006']

export async function bundleFileError(file: File, maxBytes: number) {
  const labels = texts.projects.bundle
  if (!file.name.toLowerCase().endsWith('.zip')) {
    return labels.notZip
  }
  if (file.size === 0) {
    return labels.empty
  }
  if (file.size > maxBytes) {
    return labels.tooHeavy(formatBytes(maxBytes, 1024))
  }
  const start = await file
    .slice(0, 4)
    .text()
    .catch(() => '')
  return ZIP_SIGNATURES.includes(start) ? undefined : labels.notZip
}
